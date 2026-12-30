import { postcard } from './photo';
import type { Fishing } from './fishing';
import { snapshot } from './snapshot';

export function setupAlbum(
  album: HTMLDialogElement,
  portrait: (game: Fishing, t: number) => HTMLCanvasElement,
) {
  const image = album.querySelector('img')!;
  const download = album.querySelector('a')!;
  const share = album.querySelector<HTMLButtonElement>('#share')!;
  const copy = album.querySelector<HTMLButtonElement>('#copy')!;
  const link = album.querySelector('input')!;
  const hint = album.querySelector('p')!;
  const close = album.querySelector<HTMLButtonElement>('#close')!;
  let url = '',
    generation = 0;
  const fallback =
    'Press and hold the picture to save it. If Facebook blocks saving, copy the catch link and paste it into Safari or Chrome.';
  close.onclick = () => album.close();
  album.onclose = () => {
    generation++;
    image.removeAttribute('src');
    download.removeAttribute('href');
    share.onclick = null;
    if (url) URL.revokeObjectURL(url);
    url = '';
  };
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link.value);
      hint.textContent = 'Link copied. Paste it into Safari or Chrome to save this catch.';
    } catch {
      link.hidden = false;
      link.focus();
      link.select();
      link.setSelectionRange(0, link.value.length);
      hint.textContent = 'Copy this link and open it in Safari or Chrome.';
    }
  };
  download.onclick = () => {
    hint.textContent =
      'No file? Tap Copy catch link below, then paste it into Safari or Chrome. You can also press and hold the photo.';
  };
  return (game: Fishing, t: number, restoredDate?: string) => {
    const now = new Date();
    const date =
      restoredDate ??
      new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const current = ++generation;
    close.textContent = restoredDate ? 'Back to game' : 'Back to catch';
    link.value = location.origin + location.pathname + snapshot(game, date);
    link.hidden = image.hidden = share.hidden = download.hidden = true;
    hint.textContent = 'Preparing your photo…';
    album.showModal();
    album.scrollTop = 0;
    const failed = () => {
      hint.textContent = 'Photo unavailable here. Copy the catch link and try Safari or Chrome.';
    };
    try {
      const card = postcard(portrait(game, t), game, date);
      card.toBlob(
        (blob) => {
          if (!album.open || generation !== current) return;
          if (!blob) return failed();
          game.takePhoto();
          image.alt =
            'Rob with a ' +
            game.weight.toFixed(2) +
            ' kg ' +
            game.stage.species +
            ' · Score ' +
            game.score;
          download.download =
            'river-quest-' +
            game.stage.species.toLowerCase().replaceAll(' ', '-') +
            '-' +
            game.score +
            '.jpg';
          image.src = download.href = url = URL.createObjectURL(blob);
          image.hidden = download.hidden = false;
          hint.textContent = fallback;
          // Prepare the file now. Calling share synchronously on the next tap
          // preserves the short-lived user activation required on iOS.
          try {
            const data = { files: [new File([blob], download.download, { type: blob.type })] };
            if (navigator.canShare?.(data) && navigator.share) {
              share.hidden = false;
              share.onclick = async () => {
                try {
                  await navigator.share(data);
                } catch (e) {
                  if (current === generation && !(e instanceof DOMException && e.name === 'AbortError'))
                    hint.textContent = fallback;
                }
              };
            }
          } catch {
            /* WebViews without file sharing still have the picture and link. */
          }
        },
        'image/jpeg',
        0.94,
      );
    } catch {
      failed();
    }
  };
}
