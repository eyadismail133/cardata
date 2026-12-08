import { Stack, useLocalSearchParams } from 'expo-router';
import { Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { s } from '../components/ui';

/**
 * Offline viewer for saved images, page snapshots and extracted manual folders.
 * Uses the WebView so wiring diagrams get native pinch-zoom on Android.
 */
export default function Viewer() {
  const { uri, kind, title } = useLocalSearchParams<{ uri: string; kind: string; title: string }>();
  const dir = uri.slice(0, uri.lastIndexOf('/') + 1);

  const source =
    kind === 'image'
      ? {
          html: `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=10, user-scalable=yes">
<style>html,body{margin:0;background:#fff}img{width:100%;height:auto;display:block}</style></head>
<body><img src="${uri}"></body></html>`,
          baseUrl: dir,
        }
      : { uri };

  return (
    <View style={s.screen}>
      <Stack.Screen options={{ title }} />
      {Platform.OS === 'web' ? null : (
        <WebView
          source={source}
          originWhitelist={['*']}
          allowFileAccess
          allowFileAccessFromFileURLs
          allowUniversalAccessFromFileURLs
          allowingReadAccessToURL={dir}
          setBuiltInZoomControls
          setDisplayZoomControls={false}
          scalesPageToFit
          style={{ flex: 1 }}
        />
      )}
    </View>
  );
}
