import { optimizePhoto, validatePhoto, type ImageDraft } from './photos';

type Photo = { image: ImageDraft; url: string } | { file: File; url: string };

export function photoEditor(fieldset: HTMLFieldSetElement, markDirty: () => void, productName: () => string) {
  const input = fieldset.querySelector<HTMLInputElement>('input[type=file]')!;
  const list = fieldset.querySelector<HTMLOListElement>('ol')!;
  const template = fieldset.querySelector<HTMLTemplateElement>('template')!;
  const status = fieldset.querySelector<HTMLElement>('[data-photo-status]')!;
  let photos: Photo[] = [];
  let changed = false;
  let checking = false;
  let imageUrl: (id: string) => string;

  function render() {
    list.replaceChildren();
    photos.forEach((photo, index) => {
      const row = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement;
      const image = row.querySelector<HTMLImageElement>('img')!;
      image.src = photo.url;
      image.alt = (productName().trim() || 'Producto') + ', imagen ' + (index + 1);
      row.querySelector<HTMLElement>('[data-photo-label]')!.textContent = index === 0 ? 'Portada' : 'Imagen ' + (index + 1);
      const before = row.querySelector<HTMLButtonElement>('[data-before]')!;
      const after = row.querySelector<HTMLButtonElement>('[data-after]')!;
      const move = (position: number) => {
        photos.splice(index, 1);
        photos.splice(position, 0, photo);
        render();
        list.children[position].querySelector<HTMLButtonElement>('[data-delete]')?.focus();
        changed = true;
        markDirty();
      };
      before.disabled = index === 0;
      after.disabled = index === photos.length - 1;
      before.addEventListener('click', () => move(index - 1));
      after.addEventListener('click', () => move(index + 1));
      row.querySelector<HTMLButtonElement>('[data-delete]')!.addEventListener('click', () => {
        if ('file' in photo) URL.revokeObjectURL(photo.url);
        photos.splice(index, 1);
        render();
        input.focus();
        changed = true;
        markDirty();
      });
      list.append(row);
    });
  }

  input.addEventListener('change', async () => {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length || checking) return;
    if (files.length + photos.length > 3) {
      status.textContent = 'Puedes guardar hasta tres fotografías por producto.';
      return;
    }
    checking = true;
    input.disabled = true;
    status.textContent = '';
    try {
      for (const file of files) await validatePhoto(file);
      photos.push(...files.map((file) => ({ file, url: URL.createObjectURL(file) })));
      changed = true;
      markDirty();
      render();
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'No pudimos comprobar la fotografía.';
    } finally {
      checking = false;
      input.disabled = false;
    }
  });

  return {
    set(images: ImageDraft[], url: (id: string) => string) {
      imageUrl = url;
      for (const photo of photos) if ('file' in photo) URL.revokeObjectURL(photo.url);
      photos = images.map((image) => ({ image, url: imageUrl(image.id) }));
      changed = false;
      render();
    },
    get checking() { return checking; },
    get changed() { return changed; },
    async upload(productId: string, paths: string[], send: (path: string, blob: Blob) => Promise<void>) {
      if (!changed) return null;
      const images: ImageDraft[] = [];
      for (const [index, photo] of photos.entries()) {
        if ('image' in photo) {
          images.push(photo.image);
          continue;
        }
        status.textContent = 'Preparando fotografía ' + (index + 1) + ' de ' + photos.length + '…';
        const { detail, thumb } = await optimizePhoto(photo.file);
        const id = crypto.randomUUID();
        const prefix = productId + '/' + id + '/';
        status.textContent = 'Subiendo fotografía ' + (index + 1) + ' de ' + photos.length + '…';
        for (const [suffix, version] of [['detail.webp', detail], ['thumb.webp', thumb]] as const) {
          const path = prefix + suffix;
          paths.push(path);
          await send(path, version.blob);
        }
        images.push({
          id, detail_width: detail.width, detail_height: detail.height, detail_bytes: detail.blob.size,
          thumb_width: thumb.width, thumb_height: thumb.height, thumb_bytes: thumb.blob.size,
        });
      }
      status.textContent = '';
      return images;
    },
  };
}
