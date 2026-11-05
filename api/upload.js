const { checkAdminAuth } = require('./_auth');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const session = checkAdminAuth(req);
  if (!session) {
    return res.status(401).json({ error: 'Unauthorized: Admin authentication required' });
  }

  try {
    const { filename, contentType, data } = req.body || {};

    if (!data) {
      return res.status(400).json({ error: 'No image data provided' });
    }

    if (typeof data === 'string' && (data.startsWith('data:image/') || data.startsWith('http://') || data.startsWith('https://') || data.startsWith('/'))) {
      return res.status(200).json({
        success: true,
        url: data,
        filename: filename || 'uploaded_image'
      });
    }

    return res.status(400).json({ error: 'Invalid image format. Expected valid image Data URI or URL.' });
  } catch (err) {
    console.error('Upload handler error:', err);
    return res.status(500).json({ error: 'Internal server error processing image' });
  }
};
