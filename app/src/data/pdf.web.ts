// DESIGN PREVIEW ONLY: a file input stands in for Files, and a new tab for Quick Look.
import { checkPdf, cleanFileName } from '../core/media';

export interface PickedPdf { name: string; size: number; data: string }

export function pickPdf(): Promise<PickedPdf | null> {
  return new Promise((resolve, reject) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'application/pdf,.pdf'; inp.style.display = 'none';
    inp.addEventListener('change', () => {
      const file = inp.files && inp.files[0];
      inp.remove();
      if (!file) { resolve(null); return; }
      const r = new FileReader();
      r.onload = () => {
        const url = String(r.result || ''), data = url.slice(url.indexOf(',') + 1);
        const why = checkPdf(file.size, data);
        if (why) reject(new Error(why)); else resolve({ name: cleanFileName(file.name), size: file.size, data });
      };
      r.onerror = () => reject(new Error('That PDF couldn’t be read.'));
      r.readAsDataURL(file);
    });
    document.body.appendChild(inp);
    inp.click();
  });
}

export async function showPdf(_id: string, _name: string, data: string): Promise<void> {
  const bin = atob(data), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  window.open(URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), '_blank');
}
