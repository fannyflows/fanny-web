import { toCanvas } from 'html-to-image';

/** PNG capture for `ui.screenshot` and the MCP shot hook. */
export async function captureFieldDesk(): Promise<{
  bytes: number;
  dataUrl: string;
  png: Uint8Array;
}> {
  const canvas = await toCanvas(document.body, {
    cacheBust: true,
    pixelRatio: 1,
  });
  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => {
      if (value) resolve(value);
      else reject(new Error('PNG capture failed'));
    }, 'image/png');
  });
  const png = new Uint8Array(await blob.arrayBuffer());
  return { bytes: png.byteLength, dataUrl, png };
}
