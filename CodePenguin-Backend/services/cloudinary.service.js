/**
 * Cloudinary Service
 * Handles uploading org logos to Cloudinary.
 */
const cloudinary = require('cloudinary').v2;

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

/**
 * Upload a logo buffer to Cloudinary under the org_logos/ folder.
 * @param {Buffer} fileBuffer  - the image buffer from multer
 * @param {string} orgSlug     - used as the public_id so it's predictable / overwritable
 * @returns {Promise<string>}  - secure URL of the uploaded image
 */
async function uploadOrgLogo(fileBuffer, orgSlug) {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder: 'org_logos',
                public_id: orgSlug,
                overwrite: true,
                resource_type: 'image',
                transformation: [
                    { width: 400, height: 400, crop: 'limit' },  // cap size
                    { quality: 'auto', fetch_format: 'auto' },    // optimize
                ],
            },
            (error, result) => {
                if (error) return reject(error);
                resolve(result.secure_url);
            }
        );
        uploadStream.end(fileBuffer);
    });
}

/**
 * Delete an org logo from Cloudinary (called when org is deleted).
 * @param {string} orgSlug
 */
async function deleteOrgLogo(orgSlug) {
    try {
        await cloudinary.uploader.destroy(`org_logos/${orgSlug}`);
    } catch (err) {
        console.error(`Failed to delete logo for ${orgSlug}:`, err.message);
    }
}

module.exports = { uploadOrgLogo, deleteOrgLogo };

