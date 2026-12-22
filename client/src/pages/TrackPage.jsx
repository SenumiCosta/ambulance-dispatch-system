import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import socket from '../services/socket';
import CallerMap from '../components/CallerMap';
import CallerLayout from '../components/caller/CallerLayout';
import { HealthIcon, Icon } from '../components/caller/Icon';
import {
  cleanCode,
  readLastCode,
  rememberCode,
  useDocumentTitle,
  useHospitals,
  useOnline,
  useOpenRequest,
  useWideLayout,
} from '../components/caller/hooks';
import { formatTime, useText } from '../components/caller/text';

const NO_LIVE_DATA = { position: null, bearing: null, eta: null, etaAt: null, delayed: null };

const WITH_HOSPITAL = ['Transporting', 'At Hospital', 'Completed'];
// The steps of a request, in order, for the timeline
const FLOW = ['Pending', 'Assigned', 'En Route', 'On Scene', 'Transporting', 'At Hospital', 'Completed'];
// Colour of the status badge
const BADGE_TONE = {
  Pending: 'wait',
  'On Scene': 'ok',
  'At Hospital': 'ok',
  Completed: 'ok',
  Cancelled: 'cancelled',
};

const hasPoint = (place) => Number.isFinite(place?.lat) && Number.isFinite(place?.lng);

// Flat-earth sums: close enough inside a city
const metresBetween = (a, b) => {
  const rad = Math.PI / 180;
  const north = (b.lat - a.lat) * rad;
  const east = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(north, east) * 6371000;
};

// Compass direction from a to b in degrees: 0 is north, 90 is east
const bearingBetween = (a, b) =>
  (Math.atan2((b.lng - a.lng) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180), b.lat - a.lat) * 180) / Math.PI;

// Turns the marker the short way round, so 350 to 10 degrees is a small turn and not a spin
const turnTowards = (current, from, to) => {
  if (!from || metresBetween(from, to) < 3) return current;
  const next = bearingBetween(from, to);
  if (current === null) return next;
  return current + ((((next - current) % 360) + 540) % 360) - 180;
};

// "650 m", "1.8 km"
const formatDistance = (metres) =>
  metres < 1000 ? `${Math.max(10, Math.round(metres / 10) * 10)} m` : `${(metres / 1000).toFixed(1)} km`;

/** Each step of the request, with the time it began where the server recorded it. */
function Timeline({ status, history = [], delayed, online }) {
  const { t } = useText();
  const cancelled = status === 'Cancelled';
  // A cancelled request shows the steps it reached, then the cancellation
  const reached = cancelled ? ([...history].reverse().find((step) => step.status !== 'Cancelled')?.status ?? 'Pending') : status;
  const at = Math.max(0, FLOW.indexOf(reached));
  const steps = cancelled ? [...FLOW.slice(0, at + 1), 'Cancelled'] : FLOW;
  const timeOf = (name) => {
    const step = [...history].reverse().find((entry) => entry.status === name);
    return step?.at ? formatTime(new Date(step.at)) : '';
  };

  return (
    <section className="caller-card tk-timeline">
      <div className="tk-card-head">
        <h2>{t.timelineTitle}</h2>
        <span className={`tk-live${online ? '' : ' tk-live--off'}`}>{online ? t.live : t.offlineShort}</span>
      </div>
      <ol>
        {steps.map((name, index) => {
          let state = 'next';
          if (name === 'Cancelled') state = 'cancelled';
          else if (index < at || cancelled || status === 'Completed') state = 'done';
          else if (index === at) state = delayed ? 'delayed' : 'now';
          const icon = { done: 'check', cancelled: 'x', now: 'navigation', delayed: 'triangle-alert' }[state];
          return (
            <li key={name} className={`tk-step tk-step--${state}`} aria-current={state === 'now' || state === 'delayed' ? 'step' : undefined}>
              <span className="tk-step-dot" aria-hidden="true">
                {icon && <Icon name={icon} />}
              </span>
              <span className="tk-step-name">{state === 'delayed' ? t.delayed : t.steps[name]}</span>
              <span className="tk-step-time">{state === 'now' || state === 'delayed' ? t.now : state !== 'next' && timeOf(name)}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The ambulance that is coming: its number plate and a call button. */
function AmbulanceCard({ plate, text }) {
  const { t } = useText();
  return (
    <section className="caller-card tk-amb">
      <span className="tk-amb-icon" aria-hidden="true">
        <HealthIcon name="ambulance" />
      </span>
      <div>
        <b className="plate">{plate}</b>
        <small>{text}</small>
      </div>
      <a href="tel:1990" className="tk-amb-call" aria-label={t.callAbout} title={t.callAbout}>
        <Icon name="phone" />
      </a>
    </section>
  );
}

/**
 * The card on top of the tracking map: the minutes to go (big) and how far
 * away the ambulance is, or what is happening when it is not moving.
 */
function TripCard({ tone, label, minutes, title, sub, distance }) {
  const { t } = useText();
  return (
    <section className={`trip trip--${tone}`}>
      <div className="trip-main">
        <h2 className="trip-label">{minutes != null && tone !== 'traffic' ? t.eta : label}</h2>
        {minutes != null ? (
          <p className="trip-eta">
            <strong>{minutes}</strong> {t.minutes}
          </p>
        ) : (
          <p className="trip-title">{title}</p>
        )}
        {sub && <p className="trip-sub">{sub}</p>}
      </div>
      {distance && (
        <div className="trip-side">
          <span className="trip-label">{t.distance}</span>
          <b>{distance}</b>
        </div>
      )}
    </section>
  );
}

function Tips() {
  const { t } = useText();
  return (
    <section className="caller-card">
      <h2>{t.tipsTitle}</h2>
      <ul className="caller-tips">
        {['phone', 'signpost', 'pill'].map((icon, index) => (
          <li key={icon}>
            <Icon name={icon} />
            <p>
              <b>{t.tips[index][0]}</b>
              {t.tips[index][1]}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ArriveCard() {
  const { t } = useText();
  return (
    <section className="caller-card">
      <h2>{t.arriveTitle}</h2>
      <ul className="caller-tips">
        <li>
          <Icon name="hospital" />
          <p>
            <b>{t.arriveText[0]}</b>
            {t.arriveText[1]}
          </p>
        </li>
      </ul>
    </section>
  );
}

function CodeCard({ code }) {
  const { t } = useText();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = () =>
    navigator.clipboard.writeText(`${window.location.origin}/track/${code}`).then(
      () => setCopied(true),
      () => {}
    );

  return (
    <section className="caller-card caller-code">
      <div>
        <span>{t.codeLabel}</span>
        <b>{code}</b>
        <small className="caller-code-keep">{t.codeKeep}</small>
      </div>
      {navigator.clipboard && (
        <button type="button" className="caller-btn" onClick={copy}>
          <Icon name={copied ? 'check' : 'copy'} />
          <span aria-live="polite">{copied ? t.copied : t.copyLink}</span>
        </button>
      )}
    </section>
  );
}

function ClosedCard({ cancelled }) {
  const { t } = useText();
  return (
    <section className="caller-card caller-closed">
      <p>{t.closedText}</p>
      {cancelled && (
        <a href="tel:1990" className="caller-btn caller-btn--primary caller-btn--wide">
          <Icon name="phone" />
          {t.hotlineCall}
        </a>
      )}
      <Link to="/" className="caller-btn caller-btn--wide">
        {t.newRequest}
      </Link>
    </section>
  );
}

/** Form for a tracking code. Also shown when a code is not found. */
function TrackLookup({ code = '', message = '', remember = true }) {
  const { t } = useText();
  const navigate = useNavigate();
  const [remembered] = useState(() => (code || !remember ? '' : readLastCode()));
  const [value, setValue] = useState(code || remembered);
  useDocumentTitle(`${t.lookupTitle} | ${t.brandName}`);

  const submit = (event) => {
    event.preventDefault();
    const next = cleanCode(value);
    if (next) navigate(`/track/${encodeURIComponent(next)}`);
  };

  return (
    <main className="caller-lookup">
      <form className="caller-lookup-card" onSubmit={submit}>
        <h1>{t.lookupTitle}</h1>
        {message ? (
          <p className="caller-error" role="alert">
            <Icon name="triangle-alert" />
            {message}
          </p>
        ) : (
          <p className="caller-muted">{t.lookupText}</p>
        )}
        <label className="caller-field" htmlFor="track-code">
          {t.codeLabel}
        </label>
        <div className="caller-lookup-row">
          <input
            id="track-code"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="EMG-4829A7"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            required
          />
          <button type="submit" className="caller-btn caller-btn--primary">
            {t.lookupButton}
            <Icon name="arrow-right" />
          </button>
        </div>
        {remembered && value === remembered && <p className="caller-lookup-filled">{t.lookupFilled}</p>}
        <div className="caller-lookup-help">
          <h2>{t.lookupWhereTitle}</h2>
          <ul>
            {t.lookupWhere.map((line) => (
              <li key={line}>
                <Icon name="circle-check" />
                {line}
              </li>
            ))}
            <li>
              <Icon name="phone" />
              <span>
                {t.lookupLost[0]}
                <a href="tel:1990">1990</a>
                {t.lookupLost[1]}
              </span>
            </li>
          </ul>
        </div>
        <p className="caller-alt">
          {t.lookupNeed} <Link to="/">{t.lookupRequest}</Link>
        </p>
      </form>
      <p className="caller-staff">
        {t.staffAsk} <Link to="/login">{t.staffLogin}</Link>
      </p>
    </main>
  );
}

function Tracker({ trackingCode }) {
  const { t } = useText();
  const wide = useWideLayout();
  const hospitals = useHospitals();
  const [incident, setIncident] = useState(null);
  const [error, setError] = useState(''); // 'notFound' or 'noServer'
  const online = useOnline();
  // Newest ambulance named by a dispatch event ({ id, plate }). It can be ahead of the database.
  const [dispatched, setDispatched] = useState(null);
  const [live, setLive] = useState(NO_LIVE_DATA);
  useDocumentTitle(`${trackingCode} | ${t.brandName}`);

  useEffect(() => {
    let active = true;
    let currentAmbulanceId = null;

    const refresh = () =>
      api
        .get(`/api/incidents/track/${encodeURIComponent(trackingCode)}`)
        .then(({ data }) => {
          if (!active) return;
          currentAmbulanceId ??= data.assignedAmbulance?._id ?? null;
          setIncident(data);
          setError('');
          rememberCode(trackingCode);
        })
        .catch((err) => {
          if (!active) return;
          setError(err.response?.status === 404 ? 'notFound' : 'noServer');
        });

    // A reconnected socket is a new one for the server: join the room again and
    // fetch whatever changed while the connection was down.
    const onConnect = () => {
      socket.emit('room:join', `incident:${trackingCode}`);
      refresh();
    };

    // The event may carry the whole ambulance or only its id
    const switchAmbulance = (ambulance) => {
      const id = ambulance?._id ?? ambulance;
      currentAmbulanceId = id;
      setDispatched({ id, plate: ambulance?.vehicleNumber ?? null });
      setLive(NO_LIVE_DATA);
      refresh();
    };
    const onAssigned = ({ ambulance }) => switchAmbulance(ambulance);
    const onReassigned = ({ newAmbulance }) => switchAmbulance(newAmbulance);

    // After a reassignment the old ambulance may still send a few updates
    const isCurrent = (id) => !currentAmbulanceId || id === currentAmbulanceId;

    const onLocation = ({ ambulanceId, lat, lng, etaMinutes }) => {
      if (!isCurrent(ambulanceId) || !hasPoint({ lat, lng })) return;
      const receivedAt = Date.now();
      const next = { lat, lng };
      const hasEta = Number.isFinite(etaMinutes);
      setLive((prev) => ({
        ...prev,
        position: next,
        bearing: turnTowards(prev.bearing, prev.position, next),
        eta: hasEta ? etaMinutes : prev.eta,
        etaAt: hasEta ? receivedAt + etaMinutes * 60000 : prev.etaAt,
      }));
    };
    const onTraffic = ({ ambulanceId, isDelayed, updatedEtaMinutes }) => {
      if (!isCurrent(ambulanceId)) return;
      const receivedAt = Date.now();
      const hasEta = Number.isFinite(updatedEtaMinutes);
      setLive((prev) => ({
        ...prev,
        delayed: Boolean(isDelayed),
        eta: hasEta ? updatedEtaMinutes : prev.eta,
        etaAt: hasEta ? receivedAt + updatedEtaMinutes * 60000 : prev.etaAt,
      }));
    };

    const listeners = {
      connect: onConnect,
      'dispatch:assigned': onAssigned,
      'dispatch:reassigned': onReassigned,
      'incident:updated': refresh,
      'hospital:handoverConfirmed': refresh,
      'ambulance:location': onLocation,
      'ambulance:trafficDelay': onTraffic,
    };
    Object.entries(listeners).forEach(([event, fn]) => socket.on(event, fn));

    if (socket.connected) socket.emit('room:join', `incident:${trackingCode}`);
    refresh();

    return () => {
      active = false;
      Object.entries(listeners).forEach(([event, fn]) => socket.off(event, fn));
    };
  }, [trackingCode]);

  if (!incident) {
    if (error === 'notFound') return <TrackLookup code={trackingCode} message={t.notFound} />;
    return (
      <main className="caller-lookup">
        <p className="caller-wait" role="status">
          <Icon name={error ? 'wifi-off' : 'loader-circle'} className={error ? '' : 'spin'} />
          {error ? t.noServer : t.loading}
        </p>
      </main>
    );
  }

  const saved = incident.assignedAmbulance;
  const dispatchedId = dispatched?.id ?? null;
  const ambulance = !dispatchedId || saved?._id === dispatchedId ? saved : null;
  const plate = ambulance?.vehicleNumber ?? dispatched?.plate ?? null;
  // Until the newly named ambulance sets off, show it as assigned, not the one it replaced
  const waitingForNew = Boolean(dispatchedId) && (incident.status === 'Pending' || (incident.status === 'En Route' && !ambulance));
  const status = waitingForNew ? 'Assigned' : incident.status;
  const closed = status === 'Completed' || status === 'Cancelled';
  const moving = status === 'En Route' || status === 'Transporting';
  const leg = WITH_HOSPITAL.includes(status) ? 2 : 1;

  const position = closed ? null : ([live.position, ambulance?.currentLocation].find(hasPoint) ?? null);
  const delayed = moving && (live.delayed ?? ambulance?.isTrafficDelayed ?? false);
  const destination = incident.destinationHospital;
  const hospital = hasPoint(destination?.location) ? { name: destination.name, location: destination.location } : null;
  const target = leg === 2 ? hospital?.location : incident.location;
  const routeTo = { Assigned: incident.location, 'En Route': incident.location, Transporting: hospital?.location }[status];
  const bearing = live.bearing ?? (position && routeTo ? bearingBetween(position, routeTo) : 0);
  const minutesLeft = moving && live.eta !== null ? Math.max(0, Math.round(live.eta)) : null;

  // Words on the status card
  const words = t.status[status] ?? t.status.Pending;
  let { label, title, sub = null } = words;
  if (moving) {
    if (minutesLeft === 0) title = t.arrivingNow;
    if (minutesLeft > 0) sub = t.arrivesAround(formatTime(new Date(live.etaAt)));
    else if (minutesLeft === null) sub = t.workingOutEta;
    if (status === 'Transporting' && hospital?.name) sub = hospital.name;
  }
  if (status === 'At Hospital' && hospital?.name) sub = hospital.name;
  if (status === 'Completed') {
    sub = [hospital?.name, formatTime(new Date(incident.updatedAt))].filter(Boolean).join(', ');
  }
  if (delayed) label = t.delayed;

  const distance = moving && position && hasPoint(target) ? formatDistance(metresBetween(position, target)) : null;
  const tone = { Completed: 'done', Cancelled: 'cancelled' }[status] ?? (delayed ? 'traffic' : 'normal');

  const card = {
    tone,
    label,
    minutes: minutesLeft > 0 ? minutesLeft : null,
    title,
    sub,
    distance,
  };
  const showAmbulance = Boolean(plate) && !closed && status !== 'Pending';

  const showYou = leg === 1;
  const fitPoints = [showYou ? incident.location : null, position, leg === 2 ? hospital?.location : null].filter(hasPoint);

  return (
    <main className="caller-track">
      <div className="tk-head">
        <span className={`tk-dot${online ? '' : ' tk-dot--off'}`} aria-hidden="true" />
        <div>
          <b>{trackingCode}</b>
          <small>{t.liveTracking}</small>
        </div>
        <span className={`tk-badge tk-badge--${delayed ? 'traffic' : (BADGE_TONE[status] ?? 'info')}`}>
          {delayed ? t.badge.delayed : t.badge[status]}
        </span>
      </div>

      <div className="caller-track-map">
        <CallerMap
          you={showYou ? incident.location : null}
          youLabel={t.you}
          searching={status === 'Pending'}
          ambulance={
            position && {
              position,
              bearing,
              etaLabel: minutesLeft > 0 ? t.etaShort(minutesLeft) : null,
              label: t.ambulance,
            }
          }
          routeTo={routeTo}
          delayed={delayed}
          hospitals={leg === 1 ? hospitals : []}
          destination={leg === 2 ? hospital : null}
          fitPoints={fitPoints}
          fitKey={`${status}-${ambulance?._id ?? dispatchedId}-${Boolean(position)}-${Boolean(hospital)}`}
          fitPadding={{ paddingTopLeft: [40, 150], paddingBottomRight: [40, 40] }}
          wide={wide}
        />
        <TripCard {...card} />
      </div>

      <div className="caller-sheet">
        {!online && !closed && (
          <p className="caller-notice" role="status">
            <Icon name="wifi-off" />
            {t.offline}
          </p>
        )}
        {online && error && (
          <p className="caller-notice" role="alert">
            <Icon name="triangle-alert" />
            {t[error]}
          </p>
        )}
        <p className="visually-hidden" aria-live="polite">{`${label}. ${title}`}</p>
        {showAmbulance && <AmbulanceCard plate={plate} text={delayed ? t.delayed : title} />}
        <Timeline status={status} history={incident.statusHistory} delayed={delayed} online={online} />
        {['Pending', 'Assigned', 'En Route'].includes(status) && <Tips />}
        {['Transporting', 'At Hospital'].includes(status) && <ArriveCard />}
        {closed ? <ClosedCard cancelled={status === 'Cancelled'} /> : <CodeCard code={trackingCode} />}
        <Link to="/track" state={{ manual: true }} className="caller-other">
          {t.trackOther}
        </Link>
      </div>
    </main>
  );
}

/**
 * "Track my ambulance" with no code: a request from this device that is still
 * open opens straight away. Anyone else, or someone who asked for another
 * request, gets the code form.
 */
function TrackStart() {
  const { t } = useText();
  const manual = Boolean(useLocation().state?.manual);
  const open = useOpenRequest(!manual);

  if (open.code) return <Navigate to={`/track/${open.code}`} replace />;
  if (!open.checked) {
    return (
      <main className="caller-lookup">
        <p className="caller-wait" role="status">
          <Icon name="loader-circle" className="spin" />
          {t.loading}
        </p>
      </main>
    );
  }
  return <TrackLookup remember={!manual} />;
}

export default function TrackPage() {
  const code = cleanCode(useParams().trackingCode);
  return (
    <CallerLayout page="track">
      {/* The key gives each code a fresh tracker with nothing left over from the last one */}
      {code ? <Tracker key={code} trackingCode={code} /> : <TrackStart />}
    </CallerLayout>
  );
}
