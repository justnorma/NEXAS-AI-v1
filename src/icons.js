import { IS_BETA } from './theme';

export const ICONS = {
  menu: require('../assets/ic_menu.png'),
  newChat: require('../assets/ic_new_chat.png'),
  chevronDown: require('../assets/ic_chevron_down.png'),
  chevronRight: require('../assets/ic_chevron_right.png'),
  plus: require('../assets/ic_plus.png'),
  close: require('../assets/ic_close.png'),
  arrowUp: require('../assets/ic_arrow_up.png'),
  stop: require('../assets/ic_stop.png'),
  image: require('../assets/ic_image.png'),
  camera: require('../assets/ic_camera.png'),
  file: require('../assets/ic_file.png'),
  share: require('../assets/ic_share.png'),
  refresh: require('../assets/ic_refresh.png'),
  trash: require('../assets/ic_trash.png'),
  settings: require('../assets/ic_settings.png'),
  search: require('../assets/ic_search.png'),
  check: require('../assets/ic_check.png'),
  star: require('../assets/ic_star.png'),
  emblemOfficial: require('../assets/emblem_official.png'),
  emblemBeta: require('../assets/emblem_beta.png')
};

export const BRAND_EMBLEM = IS_BETA ? ICONS.emblemBeta : ICONS.emblemOfficial;
