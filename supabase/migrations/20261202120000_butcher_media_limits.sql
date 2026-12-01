-- butcher-media: allow the files the dashboards accept (photos, videos, documents)
-- up to the project-wide 50 MB limit. It was 5 MB, JPEG/PNG/WebP only, so admin
-- content-calendar uploads and client request attachments failed with
-- "The object exceeded the maximum allowed size".
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array[
      'image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','image/avif',
      'video/mp4','video/quicktime','video/webm',
      'application/pdf','application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
where id = 'butcher-media';
