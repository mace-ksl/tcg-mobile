import * as ort from 'onnxruntime-react-native';
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import { decode as b64decode } from 'base64-arraybuffer';
import jpeg from 'jpeg-js';

const MEAN = [0.485, 0.456, 0.406];
const STD  = [0.229, 0.224, 0.225];
const DIM  = 256;

export interface Result {
  rank: number; score: number; card_id: string; name: string; set_id: string;
}

let session:  ort.InferenceSession | null = null;
let refEmb:   Float32Array | null = null;
let cardMeta: Array<{ card_id: string; name: string; set_id: string }> | null = null;

export async function loadModel() {
  if (session) return;
  const [m, e, c] = await Asset.loadAsync([
    require('../../assets/model/model.onnx'),
    require('../../assets/model/embeddings.bin'),
    require('../../assets/model/cards.json'),
  ]);
  session  = await ort.InferenceSession.create(m.localUri!);
  const eb = await FileSystem.readAsStringAsync(e.localUri!, { encoding: FileSystem.EncodingType.Base64 });
  refEmb   = new Float32Array(b64decode(eb));
  cardMeta = JSON.parse(await FileSystem.readAsStringAsync(c.localUri!));
}

export async function queryCard(uri: string, topK = 5): Promise<Result[]> {
  if (!session || !refEmb || !cardMeta) throw new Error('Model not loaded');

  // preprocess: resize → JPEG → decode → CHW float32
  const img = await ImageManipulator.manipulateAsync(
    uri, [{ resize: { width: 224, height: 224 } }],
    { format: ImageManipulator.SaveFormat.JPEG, base64: true, compress: 1.0 },
  );
  const px  = jpeg.decode(new Uint8Array(b64decode(img.base64!)), { useTArray: true }).data;
  const t   = new Float32Array(3 * 224 * 224);
  for (let i = 0; i < 224 * 224; i++) {
    t[i]               = (px[i*4]   / 255 - MEAN[0]) / STD[0];
    t[224*224 + i]     = (px[i*4+1] / 255 - MEAN[1]) / STD[1];
    t[2*224*224 + i]   = (px[i*4+2] / 255 - MEAN[2]) / STD[2];
  }

  // run model
  const out  = await session.run({ image: new ort.Tensor('float32', t, [1, 3, 224, 224]) });
  const qEmb = out['embedding'].data as Float32Array;

  // cosine search (embeddings already L2-normalised)
  const N    = refEmb.length / DIM;
  const sims = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let d = 0;
    for (let j = 0; j < DIM; j++) d += qEmb[j] * refEmb[i * DIM + j];
    sims[i] = d;
  }
  const idx = Array.from({ length: N }, (_, i) => i).sort((a, b) => sims[b] - sims[a]);
  return idx.slice(0, topK).map((i, rank) => ({
    rank: rank + 1, score: Math.round(sims[i] * 10000) / 10000,
    card_id: cardMeta![i].card_id, name: cardMeta![i].name, set_id: cardMeta![i].set_id,
  }));
}
