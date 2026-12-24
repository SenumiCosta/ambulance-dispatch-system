import { Link } from 'react-router-dom';
import Icon from './Icon';
import { APP_NAME } from '../config/app';

export default function Brand({ to = '/', tagline = 'Emergency Dispatch · Sri Lanka' }) {
  return (
    <Link to={to} className="brand" aria-label={`${APP_NAME} home`}>
      <span className="brand-mark">
        <Icon name="cross" size={16} strokeWidth={0} fill="currentColor" />
      </span>
      <span className="brand-text">
        <b>{APP_NAME}</b>
        <small>{tagline}</small>
      </span>
    </Link>
  );
}
