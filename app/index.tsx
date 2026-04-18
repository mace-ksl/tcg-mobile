import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { loadModel, queryCard, Result } from '../src/inference';

export default function App() {
  const cam = useRef<CameraView>(null);
  const [perm, askPerm]     = useCameraPermissions();
  const [ready, setReady]   = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [error, setError]   = useState('');

  useEffect(() => {
    loadModel().then(() => setReady(true)).catch(e => setError(String(e)));
  }, []);

  async function scan() {
    if (!cam.current || !ready) return;
    setLoading(true); setError('');
    try {
      const photo = await cam.current.takePictureAsync({ skipProcessing: true });
      setResults(await queryCard(photo!.uri));
    } catch (e: any) { setError(e.message ?? String(e)); }
    finally { setLoading(false); }
  }

  if (!perm) return <View style={s.bg} />;
  if (!perm.granted) return (
    <SafeAreaView style={s.center}>
      <TouchableOpacity style={s.btn} onPress={askPerm}>
        <Text style={s.btnTxt}>Allow Camera</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );

  if (results) return (
    <SafeAreaView style={s.bg}>
      <Text style={s.title}>Top Matches</Text>
      <FlatList data={results} keyExtractor={r => String(r.rank)} renderItem={({ item: r }) => (
        <View style={s.card}>
          <View style={s.row}>
            <Text style={s.rank}>#{r.rank}</Text>
            <Text style={s.score}>{(r.score * 100).toFixed(1)}%</Text>
          </View>
          <Text style={s.name}>{r.name}</Text>
          <Text style={s.meta}>{r.card_id} · {r.set_id}</Text>
        </View>
      )} />
      <TouchableOpacity style={[s.btn, { margin: 16 }]} onPress={() => setResults(null)}>
        <Text style={s.btnTxt}>Scan Again</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );

  return (
    <View style={s.bg}>
      <CameraView ref={cam} style={StyleSheet.absoluteFill} facing="back" />
      <View style={s.frameWrap} pointerEvents="none">
        <View style={s.frame} />
      </View>
      {error ? <View style={s.err}><Text style={s.errTxt}>{error}</Text></View> : null}
      <SafeAreaView style={s.bottom} edges={['bottom']}>
        {!ready && <Text style={s.hint}>Loading model…</Text>}
        {loading
          ? <ActivityIndicator size="large" color="#4fc3f7" />
          : <TouchableOpacity style={[s.btn, !ready && s.off]} onPress={scan} disabled={!ready}>
              <Text style={s.btnTxt}>Scan Card</Text>
            </TouchableOpacity>
        }
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  bg:       { flex: 1, backgroundColor: '#0f1419' },
  center:   { flex: 1, backgroundColor: '#0f1419', alignItems: 'center', justifyContent: 'center' },
  bottom:   { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', paddingBottom: 36, gap: 10 },
  frameWrap:{ ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  frame:    { width: 240, height: 336, borderWidth: 2, borderColor: 'rgba(79,195,247,0.8)', borderRadius: 8 },
  title:    { color: '#fff', fontSize: 22, fontWeight: '700', textAlign: 'center', marginTop: 16, marginBottom: 8 },
  card:     { backgroundColor: '#1a2332', marginHorizontal: 16, marginVertical: 6, padding: 14, borderRadius: 10 },
  row:      { flexDirection: 'row', justifyContent: 'space-between' },
  rank:     { color: '#4fc3f7', fontWeight: '700' },
  score:    { color: '#81c784', fontWeight: '700' },
  name:     { color: '#fff', fontSize: 16, fontWeight: '600', marginTop: 4 },
  meta:     { color: '#8899aa', fontSize: 12, marginTop: 2 },
  hint:     { color: '#aaa', fontSize: 13 },
  err:      { position: 'absolute', top: 60, left: 16, right: 16, backgroundColor: 'rgba(180,0,0,.9)', padding: 10, borderRadius: 8 },
  errTxt:   { color: '#fff', textAlign: 'center', fontSize: 13 },
  btn:      { backgroundColor: '#4fc3f7', paddingHorizontal: 40, paddingVertical: 14, borderRadius: 30 },
  off:      { opacity: 0.4 },
  btnTxt:   { color: '#0f1419', fontSize: 17, fontWeight: '700' },
});
