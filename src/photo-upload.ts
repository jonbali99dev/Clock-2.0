export async function photoUpload(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20_000_000) {
    throw new Error('Choose a JPEG, PNG, or WebP image up to 20 MB.');
  }

  let source: Blob = file;
  if (file.size > 2_000_000) {
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not read this image.'));
        img.src = url;
      });
      const ratio = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image resizing is unavailable on this device. Choose a smaller image.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      source = await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('Could not resize this image.'));
      }, 'image/webp', .82));
    } finally { URL.revokeObjectURL(url); }
  }
  if (source.size > 2_500_000) throw new Error('The resized image is too large. Choose a smaller image.');

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('Could not read this image.'));
    reader.readAsDataURL(source);
  });
}
