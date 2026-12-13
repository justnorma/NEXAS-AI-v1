const IS_BETA = process.env.APP_VARIANT === 'beta';

module.exports = {
  expo: {
    name: IS_BETA ? 'Nexas AI Beta' : 'Nexas AI',
    slug: 'nexas-ai-native',
    version: '1.0.0',
    orientation: 'portrait',
    userInterfaceStyle: 'dark',
    icon: IS_BETA ? './assets/icon-beta.png' : './assets/icon.png',
    splash: {
      image: IS_BETA ? './assets/splash-beta.png' : './assets/splash.png',
      resizeMode: 'contain',
      backgroundColor: '#0b1020'
    },
    android: {
      package: IS_BETA ? 'com.nexas.ai.beta' : 'com.nexas.ai',
      versionCode: 1,
      softwareKeyboardLayoutMode: 'resize',
      adaptiveIcon: {
        foregroundImage: IS_BETA ? './assets/adaptive-icon-beta.png' : './assets/adaptive-icon.png',
        backgroundColor: IS_BETA ? '#c2410c' : '#312e81'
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
        (IS_BETA ? 'http://192.168.1.10:9999' : 'https://nexas.example.com')
    }
  }
};
