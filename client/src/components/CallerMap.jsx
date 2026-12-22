import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { Circle, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';

// Drawn for this project. Leaflet markers take HTML strings, so only fixed
// markup goes in them; names are added with tooltips.
// Ambulance seen from above, front at the top. The marker turns it to face where it is going.
const AMBULANCE_TOP_SVG = `<svg viewBox="0 0 40 80" aria-hidden="true" focusable="false">
<rect x="1" y="19" width="5" height="7" rx="1.5" fill="#1B252E"/><rect x="34" y="19" width="5" height="7" rx="1.5" fill="#1B252E"/>
<rect x="4" y="2" width="32" height="76" rx="9" fill="#fff" stroke="#8796A3" stroke-width="1.4"/>
<path d="M8.5 19 Q20 13 31.5 19 L29.5 28 Q20 25 10.5 28 Z" fill="#284556"/>
<rect x="7" y="30" width="26" height="45" rx="4" fill="#F2F5F8" stroke="#D3DBE2"/>
<rect x="9" y="32" width="11" height="6" rx="2" fill="#FF2D3D"/><rect x="20" y="32" width="11" height="6" rx="2" fill="#3B82F6"/>
<rect x="4" y="42" width="3" height="30" fill="#D7141F"/><rect x="33" y="42" width="3" height="30" fill="#D7141F"/>
<rect x="13" y="49" width="14" height="14" rx="3.5" fill="#0B5CAD"/><path d="M18.5 52h3v3.5H25v3h-3.5V62h-3v-3.5H15v-3h3.5Z" fill="#fff"/>
<rect x="9" y="3.5" width="6" height="3" rx="1.5" fill="#FFE08A"/><rect x="25" y="3.5" width="6" height="3" rx="1.5" fill="#FFE08A"/>
</svg>`;

const COLOMBO = [6.9271, 79.8612];
const ROUTE_COLOR = { normal: '#3B82F6', delayed: '#F59E0B' };
const ACCURACY_STYLE = { color: '#3B82F6', weight: 1.5, opacity: 0.7, fillColor: '#3B82F6', fillOpacity: 0.14 };

const toPoint = ({ lat, lng }) => [lat, lng];

const htmlIcon = (html, size, anchor, options = {}) =>
  L.divIcon({ html, className: '', iconSize: size, iconAnchor: anchor, ...options });

// Fixed markup only: names are shown with tooltips, which React fills in as plain text
const ICONS = {
  you: htmlIcon('<div class="map-dot"><i></i></div>', [22, 22], [11, 11], { tooltipAnchor: [0, -16] }),
  searching: htmlIcon('<div class="map-pulse"><i></i><i></i></div>', [0, 0], [0, 0]),
  hospital: htmlIcon('<div class="map-h">H</div>', [22, 22], [11, 11], { tooltipAnchor: [14, 0] }),
  destination: htmlIcon('<div class="map-h map-h--dest">H</div>', [30, 30], [15, 15], { tooltipAnchor: [18, 0] }),
};

// Leaflet measures its box only once. Tell it when the box changes size (the
// map made bigger, a new layout), and turn mouse-wheel zoom on or off.
function SizeWatcher({ scrollZoom }) {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  useEffect(() => {
    if (scrollZoom) map.scrollWheelZoom.enable();
    else map.scrollWheelZoom.disable();
  }, [map, scrollZoom]);
  return null;
}

function PickHandler({ onPick }) {
  useMapEvents({
    click: ({ latlng }) => onPick({ lat: latlng.lat, lng: latlng.lng }),
  });
  return null;
}

// Moves the view to the points. It runs again only when `fitKey` changes, so a
// person who is moving the map is not pulled back on every GPS update.
// No animation: Leaflet throws if the page changes while a zoom is still running.
function FitView({ points, fitKey, padding }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 16, { animate: false });
    if (points.length > 1) map.fitBounds(points, { ...padding, maxZoom: 16, animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey]);
  return null;
}

// The ambulance glides between GPS points (a CSS transition). When the zoom
// changes, its place on screen jumps, so the glide is switched off until then.
function SnapOnZoom() {
  const map = useMapEvents({
    zoomstart: () => map.getContainer().classList.add('map-snap'),
    zoomend: () =>
      requestAnimationFrame(() => {
        const container = map.getContainer();
        void container.offsetWidth; // apply the new positions while gliding is still off
        container.classList.remove('map-snap');
      }),
  });
  return null;
}

function AmbulanceMarker({ position, bearing, etaLabel, delayed, label }) {
  const markerRef = useRef(null);
  const icon = useMemo(
    () =>
      htmlIcon(
        `<div class="map-amb"><div class="map-amb__car">${AMBULANCE_TOP_SVG}</div><div class="map-amb__eta" hidden></div></div>`,
        [26, 52],
        [13, 26],
        { className: 'map-moving' }
      ),
    []
  );

  // The icon stays the same element so that it can glide. Only its parts change here.
  useEffect(() => {
    const element = markerRef.current?.getElement();
    if (!element) return;
    element.querySelector('.map-amb__car').style.transform = `rotate(${bearing}deg)`;
    const bubble = element.querySelector('.map-amb__eta');
    bubble.textContent = etaLabel ?? '';
    bubble.hidden = !etaLabel;
    bubble.classList.toggle('map-amb__eta--delayed', Boolean(delayed));
  }, [bearing, etaLabel, delayed]);

  return (
    <Marker
      ref={markerRef}
      position={toPoint(position)}
      icon={icon}
      title={label}
      zIndexOffset={1000}
      keyboard={false}
      interactive={false}
    />
  );
}

/**
 * Map on the caller pages.
 * - Request page: `onPick` lets a tap or click choose the place.
 * - Tracking page: `ambulance` is the live vehicle and `routeTo` is where it is heading.
 */
export default function CallerMap({
  you,
  youLabel,
  accuracy,
  searching = false,
  onPick,
  ambulance,
  routeTo,
  delayed = false,
  hospitals = [],
  destination,
  fitPoints = [],
  fitKey,
  fitPadding = { padding: [50, 50] },
  wide = false,
  scrollZoom = wide, // off for a small map inside a page, so the mouse wheel still scrolls the page
}) {
  const pinEvents = useMemo(
    () => ({
      dragend: (event) => {
        const { lat, lng } = event.target.getLatLng();
        onPick?.({ lat, lng });
      },
    }),
    [onPick],
  );
  const routeColor = delayed ? ROUTE_COLOR.delayed : ROUTE_COLOR.normal;
  const route = ambulance && routeTo ? [toPoint(ambulance.position), toPoint(routeTo)] : null;

  return (
    <MapContainer center={COLOMBO} zoom={12} className="caller-map" zoomControl={wide} scrollWheelZoom={scrollZoom}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <SizeWatcher scrollZoom={scrollZoom} />
      {onPick && <PickHandler onPick={onPick} />}
      <SnapOnZoom />
      <FitView points={fitPoints.map(toPoint)} fitKey={fitKey} padding={fitPadding} />

      {hospitals.map((hospital) => (
        <Marker
          key={hospital.id ?? `${hospital.location.lat},${hospital.location.lng}`}
          position={toPoint(hospital.location)}
          icon={ICONS.hospital}
          keyboard={false}
        >
          <Tooltip direction="auto" className="map-tip map-tip--light">
            {hospital.name}
          </Tooltip>
        </Marker>
      ))}
      {destination && (
        <Marker
          position={toPoint(destination.location)}
          icon={ICONS.destination}
          zIndexOffset={400}
          keyboard={false}
          interactive={false}
        >
          {destination.name && (
            <Tooltip permanent direction="auto" className="map-tip map-tip--light map-tip--dest">
              {destination.name}
            </Tooltip>
          )}
        </Marker>
      )}

      {you && accuracy != null && (
        <Circle center={toPoint(you)} radius={accuracy} pathOptions={ACCURACY_STYLE} interactive={false} />
      )}
      {you && searching && <Marker position={toPoint(you)} icon={ICONS.searching} interactive={false} keyboard={false} />}

      {route && (
        <>
          <Polyline positions={route} pathOptions={{ color: '#0B1220', weight: 11, opacity: 0.9 }} interactive={false} />
          <Polyline positions={route} pathOptions={{ color: routeColor, weight: 6.5 }} interactive={false} />
        </>
      )}

      {you && (
        <Marker
          position={toPoint(you)}
          icon={ICONS.you}
          zIndexOffset={500}
          keyboard={false}
          // On the request page the pin can also be dragged to the right spot
          interactive={Boolean(onPick)}
          draggable={Boolean(onPick)}
          eventHandlers={pinEvents}
        >
          {youLabel && (
            <Tooltip permanent direction="top" className="map-tip">
              {youLabel}
            </Tooltip>
          )}
        </Marker>
      )}
      {ambulance && <AmbulanceMarker {...ambulance} delayed={delayed} />}
    </MapContainer>
  );
}
