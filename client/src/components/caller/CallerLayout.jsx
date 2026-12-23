import '@fontsource-variable/figtree';
import { Link } from 'react-router-dom';
import { BrandMark, HealthIcon, Icon } from './Icon';
import { useText } from './text';
import '../../pages/caller.css';

/** Top bar of the public pages: the name, a link to the other page and the hotline. */
function CallerHeader({ page }) {
  const { t } = useText();

  return (
    <header className="ch">
      <Link to="/" className="ch-brand">
        <BrandMark />
        <span>
          <b>{t.brandName}</b>
          <small>{t.brandTag}</small>
        </span>
      </Link>

      {page === 'track' ? (
        <Link to="/" className="ch-btn" aria-label={t.navRequest}>
          <HealthIcon name="ambulance" />
          <span className="ch-long">{t.navRequest}</span>
          <span className="ch-short">{t.navRequestShort}</span>
        </Link>
      ) : (
        <Link to="/track" className="ch-btn" aria-label={t.navTrack}>
          <Icon name="map-pin" />
          <span className="ch-long">{t.navTrack}</span>
          <span className="ch-short">{t.navTrackShort}</span>
        </Link>
      )}

      <a className="ch-btn ch-call" href="tel:1990" aria-label={t.hotlineCall}>
        <Icon name="phone" />
        <span className="ch-call-word">{t.callWord}</span> 1990
      </a>
    </header>
  );
}

/** Shell of the public caller pages: header and the page itself. */
export default function CallerLayout({ page, children }) {
  return (
    <div className="caller-app" lang="en">
      <CallerHeader page={page} />
      {children}
    </div>
  );
}
