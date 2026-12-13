// Display names for the platform ids the extension sends. Unknown ids are hosts
// of sites people added themselves ("hidive.com"), shown as they are.
const NAMES = {
  netflix: 'Netflix',
  prime: 'Prime Video',
  'prime video': 'Prime Video',
  youtube: 'YouTube',
  crunchyroll: 'Crunchyroll',
  manual: 'Added by hand',
};

export const platformName = (id = '') => NAMES[id] || id;
