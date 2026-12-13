const IS_BETA = process.env.APP_VARIANT === 'beta';

module.exports = {
  expo: {
    name: IS_BETA ? 'Nexas AI Beta' : 'Nexas AI',
    slug: 'nexas-ai-native',
    version: '2.0.0',
    orientation: 'portrait',
    userInterfaceStyle: 'dark',
    backgroundColor: '#0B0B0D',
    icon: IS_BETA ? './assets/icon-beta.png' : './assets/icon.png',
    splash: {
      image: IS_BETA ? './assets/splash-beta.png' : './assets/splash.png',
      resizeMode: 'contain',
      backgroundColor: '#0B0B0D'
    },
    android: {
      package: IS_BETA ? 'com.nexas.ai.beta' : 'com.nexas.ai',
      versionCode: 2,
      backgroundColor: '#0B0B0D',
      softwareKeyboardLayoutMode: 'resize',
      adaptiveIcon: {
        foregroundImage: IS_BETA ? './assets/adaptive-icon-beta.png' : './assets/adaptive-icon.png',
        backgroundColor: IS_BETA ? '#0D0B09' : '#090A0E'
      }
    },
    plugins: [
      [
        'expo-build-properties',
        {
          android: {
            usesCleartextTraffic: true
          }
        }
      ]
    ],
    extra: {
      variant: IS_BETA ? 'beta' : 'official',
      defaultServerUrl:
        process.env.DEFAULT_SERVER_URL ||
        (IS_BETA ? 'http://127.0.0.1:9999' : 'http://127.0.0.1')
    }
  }
};
