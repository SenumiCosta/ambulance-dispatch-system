import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import CallerMap from '../components/CallerMap';
import CallerLayout from '../components/caller/CallerLayout';
import { HealthIcon, Icon } from '../components/caller/Icon';
import {
  rememberCode,
  useDocumentTitle,
  useHospitals,
  useOnline,
  useOpenRequest,
  useWideLayout,
} from '../components/caller/hooks';
import { useText } from '../components/caller/text';

const TYPES = [
  { value: 'Cardiac', icon: 'heart' },
  { value: 'Accident', icon: 'accident' },
  { value: 'Trauma', icon: 'injury' },
  { value: 'Maternity', icon: 'pregnant' },
  { value: 'Other', icon: 'question' },
];

// Same rule as the server: an optional +, then 9 to 15 digits once spaces, brackets and dashes are gone
const PHONE = /^\+?\d{9,15}$/;

// Where to take the caller when a check fails
const PROBLEM_PLACE = {
  errPhone: 'field-callerPhone',
  errName: 'field-callerName',
  errType: 'step-type',
  errPlace: 'step-place',
};

// "6.9147° N, 79.8698° E"
const coordinates = ({ lat, lng }) =>
  `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? 'E' : 'W'}`;

// Turns a point on the map into a short street address, using OpenStreetMap's
// free Nominatim service (the same data as the map). Its rules allow about one
// lookup a second, so the form waits until the pin stops moving.
const REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse';

/** "No. 12, 5th Lane, Kollupitiya, Colombo" from a Nominatim answer */
const shortAddress = (data) => {
  const a = data.address ?? {};
  const street = [a.house_number, a.road].filter(Boolean).join(' ');
  const parts = [
    a.amenity ?? a.building ?? a.shop,
    street,
    a.neighbourhood ?? a.suburb ?? a.quarter,
    a.city ?? a.town ?? a.village ?? a.county,
  ].filter(Boolean);
  const unique = [...new Set(parts)];
  if (unique.length) return unique.join(', ');
  return (data.display_name ?? '').split(', ').slice(0, 3).join(', ');
};

/** The address at `{ lat, lng }`, or '' if the place has none. */
async function addressAt({ lat, lng }, signal) {
  const query = new URLSearchParams({
    format: 'jsonv2',
    lat: String(lat),
    lon: String(lng),
    zoom: '18',
    addressdetails: '1',
    'accept-language': 'en',
  });
  const response = await fetch(`${REVERSE_URL}?${query}`, { signal });
  if (!response.ok) throw new Error(`Address lookup failed (${response.status})`);
  return shortAddress(await response.json());
}

/**
 * Pop-up shown when "Detect GPS" fails: how to turn location on, on this
 * kind of device, then try again or mark the place on the map instead.
 */
function LocationHelp({ reason, computer, onRetry, onUseMap, onClose }) {
  const { t } = useText();
  const insecure = reason === 'insecure';
  const blocked = reason === 'errGpsBlocked';
  const steps = insecure ? [] : t.helpSteps[`${blocked ? 'blocked' : 'off'}${computer ? 'Computer' : 'Phone'}`];
  let why = t.helpNotFound;
  if (insecure) why = t.helpInsecure;
  else if (blocked) why = t.helpBlocked;

  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="caller-dialog-back" onClick={onClose}>
      <div
        className="caller-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="caller-dialog-close" onClick={onClose} aria-label={t.close}>
          <Icon name="x" />
        </button>
        <h2 id="help-title">{t.helpTitle}</h2>
        <p>{why}</p>
        {steps.length > 0 && (
          <ol>
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        )}
        <div className="caller-dialog-buttons">
          {!insecure && (
            <button type="button" className="caller-btn caller-btn--primary caller-btn--wide" onClick={onRetry} autoFocus>
              <Icon name="locate-fixed" />
              {t.helpRetry}
            </button>
          )}
          <button
            type="button"
            className={`caller-btn caller-btn--wide${insecure ? ' caller-btn--primary' : ''}`}
            onClick={onUseMap}
            autoFocus={insecure}
          >
            <Icon name="map-pin" />
            {t.helpMap}
          </button>
        </div>
      </div>
    </div>
  );
}

function FieldError({ text }) {
  return (
    <p className="caller-error" role="alert">
      <Icon name="triangle-alert" />
      {text}
    </p>
  );
}

function RequestForm() {
  const { t } = useText();
  const navigate = useNavigate();
  const wide = useWideLayout();
  const hospitals = useHospitals();
  const { code: openRequest } = useOpenRequest();
  const online = useOnline();
  useDocumentTitle(`${t.heroTitle} | ${t.brandName}`);

  const [type, setType] = useState('');
  const [pin, setPin] = useState(null);
  const [accuracy, setAccuracy] = useState(null); // metres, only for a GPS fix
  const [locateCount, setLocateCount] = useState(0); // moves the map to a new GPS fix
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [fields, setFields] = useState({ address: '', callerName: '', callerPhone: '', notes: '' });
  const [error, setError] = useState(''); // a key of the text, so it follows the language
  const [sending, setSending] = useState(false);
  const [bigMap, setBigMap] = useState(false);
  const [help, setHelp] = useState(''); // why location failed, while the pop-up is open
  const [addressState, setAddressState] = useState(''); // finding | filled | none

  // The address lookup waits until the pin stops moving, and drops an old answer
  const lookup = useRef({ timer: 0, request: null });
  const typedAddress = useRef(false); // never overwrite what the person typed

  const clearError = (key) => setError((current) => (current === key ? '' : current));

  const findAddress = useCallback((point) => {
    const current = lookup.current;
    clearTimeout(current.timer);
    current.request?.abort();
    if (typedAddress.current) return;
    setAddressState('finding');
    current.timer = setTimeout(async () => {
      const request = new AbortController();
      current.request = request;
      try {
        const text = await addressAt(point, request.signal);
        if (typedAddress.current) {
          setAddressState('');
          return;
        }
        setFields((prev) => ({ ...prev, address: text.slice(0, 300) }));
        setAddressState(text ? 'filled' : 'none');
      } catch (err) {
        if (err.name !== 'AbortError') setAddressState('none');
      }
    }, 700);
  }, []);

  useEffect(() => {
    const current = lookup.current;
    return () => {
      clearTimeout(current.timer);
      current.request?.abort();
    };
  }, []);

  // Back to the small map, with the pin in the middle of it
  const shrinkMap = useCallback(() => {
    setBigMap(false);
    setLocateCount((count) => count + 1);
  }, []);

  // The big map closes with Escape, and the page behind it stays still
  useEffect(() => {
    if (!bigMap) return undefined;
    const onKey = (event) => event.key === 'Escape' && shrinkMap();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [bigMap, shrinkMap]);

  // `ask` is true when the person pressed the button: then a failure opens the
  // pop-up that explains how to turn location on.
  const locate = useCallback((ask = false) => {
    if (!navigator.geolocation) {
      setGpsError('errNoGps');
      return;
    }
    // Opened from a plain http link (not localhost): the browser never shares location
    if (!window.isSecureContext) {
      setGpsError('errGps');
      if (ask) setHelp('insecure');
      return;
    }
    setGpsError('');
    setHelp('');
    setLocating(true);
    const found = ({ coords }) => {
      const point = { lat: coords.latitude, lng: coords.longitude };
      setPin(point);
      findAddress(point);
      setAccuracy(Math.round(coords.accuracy));
      setLocateCount((count) => count + 1);
      setLocating(false);
      setError((current) => (current === 'errPlace' ? '' : current));
    };
    const failed = (err) => {
      const reason = err.code === err.PERMISSION_DENIED ? 'errGpsBlocked' : 'errGps';
      setGpsError(reason);
      setLocating(false);
      if (ask) setHelp(reason);
    };
    // Laptops often have no GPS, so a precise fix can time out. Then ask again
    // for a rough one (from Wi-Fi), which the person can correct on the map.
    navigator.geolocation.getCurrentPosition(
      found,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) failed(err);
        else
          navigator.geolocation.getCurrentPosition(found, failed, {
            enableHighAccuracy: false,
            timeout: 15000,
            maximumAge: 300000,
          });
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  }, [findAddress]);

  // A person who already allowed location for this site is found straight away.
  // Everyone else is asked only when they press the button.
  useEffect(() => {
    let active = true;
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((permission) => {
        if (active && permission.state === 'granted') locate();
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [locate]);

  const pick = (point) => {
    setPin(point);
    setAccuracy(null);
    setGpsError('');
    clearError('errPlace');
    findAddress(point);
  };

  const closeHelp = useCallback(() => setHelp(''), []);

  const chooseType = (value) => {
    setType(value);
    clearError('errType');
  };

  const setField = (event) => {
    const { name, value } = event.target;
    setFields((prev) => ({ ...prev, [name]: value }));
    if (name === 'address') {
      typedAddress.current = value.trim() !== '';
      setAddressState('');
    }
    if (name === 'callerName') clearError('errName');
    if (name === 'callerPhone') clearError('errPhone');
  };

  // In the order the questions are on the page
  const findProblem = () => {
    if (!PHONE.test(fields.callerPhone.replace(/[\s()-]/g, ''))) return 'errPhone';
    if (!fields.callerName.trim()) return 'errName';
    if (!type) return 'errType';
    if (!pin) return 'errPlace';
    return '';
  };

  const submit = async (event) => {
    event.preventDefault();
    const problem = findProblem();
    if (problem) {
      setError(problem);
      const target = document.getElementById(PROBLEM_PLACE[problem]);
      if (target?.tagName === 'INPUT') target.focus();
      else target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setError('');
    setSending(true);
    try {
      const { data } = await api.post('/api/incidents', {
        callerName: fields.callerName.trim(),
        callerPhone: fields.callerPhone,
        emergencyType: type,
        location: { ...pin, address: fields.address.trim() },
        notes: fields.notes.trim(),
      });
      rememberCode(data.trackingCode);
      navigate(`/track/${data.trackingCode}`);
    } catch (err) {
      setError(err.response?.status === 400 ? 'errDetails' : 'errNotSent');
      setSending(false);
    }
  };

  let placeNote;
  if (locating) {
    placeNote = (
      <p className="caller-note">
        <Icon name="loader-circle" className="spin" />
        {t.locating}
      </p>
    );
  } else if (gpsError) {
    placeNote = (
      <p className="caller-note caller-note--warn" role="alert">
        <Icon name="triangle-alert" />
        {t[gpsError]}
      </p>
    );
  } else if (pin) {
    placeNote = (
      <p className="caller-note caller-note--ok">
        <span className="caller-coords">
          {accuracy != null ? t.gpsLocked : t.pinPlaced} {coordinates(pin)}
          {accuracy != null && ` ${t.accuracy(accuracy)}`}
        </span>
        <small>{wide ? t.fixClick : t.fixTap}</small>
      </p>
    );
  } else {
    placeNote = <p className="caller-note caller-note--hint">{wide ? t.placeHintClick : t.placeHintTap}</p>;
  }

  const map = (
    <CallerMap
      you={pin}
      youLabel={t.you}
      accuracy={accuracy != null && accuracy < 1000 ? accuracy : null}
      onPick={pick}
      hospitals={hospitals}
      fitPoints={pin ? [pin] : []}
      fitKey={locateCount}
      wide={wide}
      scrollZoom={bigMap}
    />
  );

  const addressNote = addressState && (
    <p className={`caller-field-note${addressState === 'none' ? ' caller-field-note--none' : ''}`}>
      <Icon
        name={{ finding: 'loader-circle', filled: 'circle-check', none: 'map-pin' }[addressState]}
        className={addressState === 'finding' ? 'spin' : ''}
      />
      {{ finding: t.addressFinding, filled: t.addressFilled, none: t.addressNone }[addressState]}
    </p>
  );

  const computer = !window.matchMedia?.('(pointer: coarse)').matches;

  return (
    <main className="caller-request">
      <form className="caller-form" onSubmit={submit} noValidate>
        <div className="caller-badges">
          <span className={`caller-online${online ? '' : ' caller-online--off'}`} role="status">
            <i aria-hidden="true" />
            {online ? t.onlineYes : t.onlineNo}
          </span>
          <span className="caller-nologin">{t.noLogin}</span>
        </div>

        <section className="caller-hero">
          <h1>{t.heroTitle}</h1>
          <p>{t.heroText}</p>
        </section>

        {openRequest && (
          <Link to={`/track/${openRequest}`} className="caller-open">
            <Icon name="map-pin" />
            <span>{t.openRequest(openRequest)}</span>
            <b>
              {t.openRequestLink}
              <Icon name="arrow-right" />
            </b>
          </Link>
        )}

        <div className="caller-two">
          <label className="caller-field">
            <span>
              {t.phone} <em aria-hidden="true">*</em>
            </span>
            <span className="caller-input">
              <Icon name="phone" />
              <input
                id="field-callerPhone"
                name="callerPhone"
                type="tel"
                inputMode="tel"
                value={fields.callerPhone}
                onChange={setField}
                autoComplete="tel"
                placeholder="077 123 4567"
                required
                aria-invalid={error === 'errPhone'}
              />
            </span>
          </label>
          <label className="caller-field">
            <span>
              {t.name} <em aria-hidden="true">*</em>
            </span>
            <span className="caller-input">
              <Icon name="user-round" />
              <input
                id="field-callerName"
                name="callerName"
                value={fields.callerName}
                onChange={setField}
                autoComplete="name"
                maxLength={100}
                required
                aria-invalid={error === 'errName'}
              />
            </span>
          </label>
        </div>
        {(error === 'errName' || error === 'errPhone') && <FieldError text={t[error]} />}

        <section className="caller-step" id="step-type" aria-labelledby="step-type-title">
          <h2 id="step-type-title" className="caller-label">
            {t.stepType} <em aria-hidden="true">*</em>
          </h2>
          <div className="caller-types" role="radiogroup" aria-labelledby="step-type-title">
            {TYPES.map(({ value, icon }) => (
              <label key={value} className="caller-type">
                <input
                  type="radio"
                  name="emergencyType"
                  value={value}
                  checked={type === value}
                  onChange={() => chooseType(value)}
                />
                <HealthIcon name={icon} />
                <span>{t.types[value]}</span>
              </label>
            ))}
          </div>
          {error === 'errType' && <FieldError text={t.errType} />}
        </section>

        <section className="caller-step" id="step-place" aria-labelledby="step-place-title">
          <div className="caller-label-row">
            <h2 id="step-place-title" className="caller-label">
              {t.stepPlace} <em aria-hidden="true">*</em>
            </h2>
            <button type="button" className="caller-detect" onClick={() => locate(true)} disabled={locating}>
              <Icon name={locating ? 'loader-circle' : 'locate-fixed'} className={locating ? 'spin' : ''} />
              {locating ? t.locating : t.detectGps}
            </button>
          </div>
          <input
            className="caller-text"
            name="address"
            value={fields.address}
            onChange={setField}
            maxLength={300}
            autoComplete="street-address"
            placeholder={t.addressPlaceholder}
            aria-labelledby="step-place-title"
          />
          <div aria-live="polite">{addressNote}</div>
          {!bigMap && placeNote}
          {error === 'errPlace' && <FieldError text={t.errPlace} />}

          {bigMap && <div className="caller-map-back" onClick={shrinkMap} />}
          <div
            className={`caller-mapcard${bigMap ? ' caller-mapcard--big' : ''}`}
            role={bigMap ? 'dialog' : undefined}
            aria-modal={bigMap || undefined}
            aria-label={bigMap ? t.stepPlace : undefined}
          >
            <div className="caller-mapcard-head">
              <span>{t.mapTitle}</span>
              <button
                type="button"
                className="caller-map-size"
                onClick={bigMap ? shrinkMap : () => setBigMap(true)}
                aria-label={bigMap ? t.mapSmaller : t.mapBigger}
                title={bigMap ? t.mapSmaller : t.mapBigger}
              >
                <Icon name={bigMap ? 'minimize-2' : 'maximize-2'} />
              </button>
            </div>
            <div className="caller-minimap">
              {map}
              {bigMap && (
                <button type="button" className="caller-locate" onClick={() => locate(true)} disabled={locating}>
                  <Icon name={locating ? 'loader-circle' : 'locate-fixed'} className={locating ? 'spin' : ''} />
                  {locating ? t.locating : t.useLocation}
                </button>
              )}
            </div>
            {bigMap && (
              <div className="caller-map-bar">
                {placeNote}
                <button type="button" className="caller-btn caller-btn--primary caller-map-done" onClick={shrinkMap}>
                  <Icon name="check" />
                  {t.mapDone}
                </button>
              </div>
            )}
          </div>
        </section>

        <label className="caller-field">
          <span>
            {t.details} <small>{t.optional}</small>
          </span>
          <textarea
            name="notes"
            value={fields.notes}
            onChange={setField}
            maxLength={500}
            rows={3}
            placeholder={t.detailsPlaceholder}
          />
        </label>

        {(error === 'errDetails' || error === 'errNotSent') && <FieldError text={t[error]} />}
        <button type="submit" className="caller-cta" disabled={sending}>
          {sending ? <Icon name="loader-circle" className="spin" /> : <HealthIcon name="ambulance" />}
          {sending ? t.sending : t.submit}
        </button>

        <p className="caller-voice">
          <span>{t.unableToType}</span>
          <a href="tel:1990">
            <Icon name="phone" />
            {t.voiceCall}
          </a>
        </p>
      </form>

      <p className="caller-staff">
        {t.staffAsk} <Link to="/login">{t.staffLogin}</Link>
      </p>

      {help && (
        <LocationHelp
          reason={help}
          computer={computer}
          onRetry={() => locate(true)}
          onUseMap={() => {
            setHelp('');
            setBigMap(true);
          }}
          onClose={closeHelp}
        />
      )}
    </main>
  );
}

export default function CallerPage() {
  return (
    <CallerLayout page="request">
      <RequestForm />
    </CallerLayout>
  );
}
