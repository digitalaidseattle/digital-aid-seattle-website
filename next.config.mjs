/** @type {import('next').NextConfig} */
const config = {
  images: {
    remotePatterns: [
      {
        hostname: 'cdn.sanity.io',
      }
    ],
    loader: 'custom',
  },
  outputFileTracingIncludes: {
    '/api/chat': ['./data/chat-knowledge.md'],
  },
  modularizeImports: {
    '@mui/icons-material': {
      transform: '@mui/icons-material/{{member}}',
    },
  },
  async redirects() {
    return [
      {
        source: '/support_us',
        destination: '/donate',
        permanent: false,
      },
      {
        source: '/cadre',
        destination: '/team',
        permanent: true,
      },
    ]
  },
}

export default config
