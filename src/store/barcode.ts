import { Camera, CameraView } from 'expo-camera';

import { OFF_FIELDS, OFF_SEARCH_FIELDS, offCountry, offSearchQuery, parseOffProduct, parseOffSearch, type FoodSearchHit } from '@/lib/food';

/** Apple's built-in scanner (iOS 16+); not on web or the simulator. */
export const canScan = CameraView.isModernBarcodeScannerAvailable;

const HEADERS = { 'User-Agent': 'GymHub/1.0 (personal iOS workout app)' };

let sub: ReturnType<typeof CameraView.onModernBarcodeScanned> | undefined;

/**
 * Open the system barcode scanner and call `onCode` with the first product code read.
 * Returns an error message if the camera can't be used.
 */
export async function scanBarcode(onCode: (code: string) => void): Promise<string | null> {
  const perm = await Camera.requestCameraPermissionsAsync();
  if (!perm.granted) return 'GymHub needs the camera to scan barcodes. You can turn it on in the iPhone Settings app under GymHub.';
  sub?.remove();
  sub = CameraView.onModernBarcodeScanned(({ data }) => {
    sub?.remove();
    sub = undefined;
    CameraView.dismissScanner().catch(() => {});
    onCode(data);
  });
  await CameraView.launchScanner({ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'], isHighlightingEnabled: true });
  return null;
}

/** Look a barcode up on Open Food Facts (free, crowd-sourced). */
export async function lookupBarcode(barcode: string): Promise<ReturnType<typeof parseOffProduct>> {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${OFF_FIELDS}`, {
    headers: HEADERS,
  });
  // Unknown barcodes come back as 404 with a JSON body; anything else is a network or server problem.
  if (!res.ok && res.status !== 404) throw new Error(`Open Food Facts didn’t answer (error ${res.status}). Try again, or enter it from the label.`);
  return parseOffProduct(await res.json(), barcode);
}

/**
 * Search Open Food Facts by name, products from the phone's country first.
 * Results have no nutrition; open one with `lookupBarcode(hit.code)`.
 */
export async function searchFoods(text: string): Promise<FoodSearchHit[]> {
  const run = async (country?: string) => {
    const q = encodeURIComponent(offSearchQuery(text, country));
    const res = await fetch(`https://search.openfoodfacts.org/search?q=${q}&page_size=25&fields=${OFF_SEARCH_FIELDS}`, { headers: HEADERS });
    if (!res.ok) throw new Error(`Open Food Facts search didn’t answer (error ${res.status}). Try again in a moment.`);
    return parseOffSearch(await res.json());
  };
  const country = offCountry(Intl.DateTimeFormat().resolvedOptions().locale);
  const local = await run(country);
  return local.length || !country ? local : run();
}
