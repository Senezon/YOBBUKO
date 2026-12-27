const app = require('./app.json');

module.exports = ({ config }) => ({
  ...app.expo,
  ...config,
  android: {
    ...app.expo.android,
    ...config.android,
    config: {
      ...app.expo.android?.config,
      ...config.android?.config,
      googleMaps: {
        ...app.expo.android?.config?.googleMaps,
        ...config.android?.config?.googleMaps,
        ...(process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY
          ? { apiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY }
          : {}),
      },
    },
  },
});
