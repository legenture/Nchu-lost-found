import { post } from './api';
import { compressImage } from './utils';

// 压缩图片并上传到后端，返回可访问的 URL（数据库只存 URL，不存 base64）
export async function uploadImage(file, maxWidth = 800) {
  const dataUrl = await compressImage(file, maxWidth);
  const data = await post('/upload', { image: dataUrl });
  return data.url;
}
