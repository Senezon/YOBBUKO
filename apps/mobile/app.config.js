const androidMapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
const iosMapsApiKey = process.env.EXPO_PUBLIC_IOS_GOOGLE_MAPS_API_KEY || process.env.IOS_GOOGLE_MAPS_API_KEY;

module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    ...(androidMapsApiKey || iosMapsApiKey
      ? [[
          'react-native-maps',
          {
            ...(androidMapsApiKey ? { androidGoogleMapsApiKey: androidMapsApiKey } : {}),
            ...(iosMapsApiKey ? { iosGoogleMapsApiKey: iosMapsApiKey } : {}),
          },
        ]]
      : []),
  ],
});
