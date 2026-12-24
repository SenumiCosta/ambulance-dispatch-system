// Display info for each staff role (labels, icons, colours, nav links)

export const ROLE_META = {
  admin: {
    label: 'Admin',
    title: 'System Administrator',
    icon: 'shield',
    tone: 'tone-violet',
    description: 'Manages staff accounts, fleet and hospitals',
  },
  dispatcher: {
    label: 'Dispatcher',
    title: 'Control Room Dispatcher',
    icon: 'headset',
    tone: 'tone-blue',
    description: 'Control room: assigns and tracks ambulances',
  },
  crew: {
    label: 'Ambulance Crew',
    title: 'Ambulance Crew',
    icon: 'ambulance',
    tone: 'tone-red',
    description: 'Drivers and paramedics on the road',
  },
  hospital: {
    label: 'Hospital Staff',
    title: 'ETU Medical Staff',
    icon: 'hospital',
    tone: 'tone-green',
    description: 'ETU staff receiving incoming patients',
  },
};

export const STAFF_ROLES_BY_ROLE = {
  admin: ['Admin'],
  dispatcher: ['Dispatcher'],
  crew: ['Paramedic', 'Driver'],
  hospital: ['HospitalStaff'],
};

// Staff navigation. Logged in: only the links for your role. Logged out: all
// links stay visible so pages without login (still on mock auth) remain reachable.
export const NAV_LINKS = [
  { to: '/dispatcher', label: 'Control Room', icon: 'headset', roles: ['admin', 'dispatcher'] },
  { to: '/crew', label: 'Crew', icon: 'ambulance', roles: ['admin', 'crew'] },
  { to: '/hospital', label: 'ETU Portal', icon: 'hospital', roles: ['admin', 'hospital'] },
  { to: '/admin/fleet', label: 'Fleet', icon: 'grid', roles: ['admin'] },
  { to: '/admin/hospitals', label: 'Hospitals', icon: 'pin', roles: ['admin'] },
  { to: '/admin/crew', label: 'Staff & Shifts', icon: 'users', roles: ['admin', 'dispatcher'] },
];

export const initials = (name = '') =>
  name
    .replace(/^Dr\.?\s+/i, '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || '?';
