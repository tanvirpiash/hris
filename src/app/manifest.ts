import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
   return {
      name: 'HRIS',
      short_name: 'HRIS',
      description: 'People-first HR information system',
      start_url: '/',
      display: 'standalone',
      background_color: '#faf7f5',
      theme_color: '#5b3fa8',
      icons: [
         { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
         { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
         { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
   };
}
