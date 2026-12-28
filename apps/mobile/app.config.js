const mapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY;

module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    ['expo-location', {
      locationWhenInUsePermission: 'YOBBUKO utilise votre position uniquement lorsque vous êtes en ligne ou effectuez une livraison, afin de vous attribuer des courses et d’informer le client.',
    }],
    ...(mapsApiKey
      ? [['react-native-maps', { androidGoogleMapsApiKey: mapsApiKey }]]
      : []),
  ],
});