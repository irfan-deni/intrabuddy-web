// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  ssr: process.env.NUXT_SSR !== 'false',
  modules: [
    '@nuxtjs/tailwindcss',
    '@primevue/nuxt-module',
    '@nuxtjs/supabase'
  ],

  css: [
    'primeicons/primeicons.css',
    '~/assets/css/main.css'
  ],

  tailwindcss: {
    config: {
      content: [
        './app/**/*.{vue,js,ts}',
        './components/**/*.{vue,js,ts}',
        './layouts/**/*.{vue,js,ts}',
        './pages/**/*.{vue,js,ts}'
      ]
    }
  },

  primevue: {
    components: {
      include: ['Card', 'Checkbox', 'InputText', 'Password']
    },
    options: {
      ripple: true,
      theme: 'none' 
    }
  },

  supabase: {
    redirect: false,
    types: '~/types/supabase'
  },

  app: {
    head: {
      viewport: 'width=device-width, initial-scale=1, maximum-scale=5',
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/icons/icon-32.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/icons/icon-180.png' }
      ]
    }
  },

  routeRules: {
    '/api/**': { cors: true }
  },

  $development: {
    css: ['~/assets/css/devtools.css'],
    hooks: {
      // The DevTools component inspector requests this tracer module without Nuxt's
      // Vite asset base (/_nuxt), which 404s. Rewrite it to the served path in dev.
      'vite:serverCreated'(server) {
        server.middlewares.use((req, _res, next) => {
          const url = req.url
          if (url?.startsWith('/@id/vite-plugin-vue-tracer/')) {
            req.url = '/_nuxt' + url
          }
          next()
        })
      }
    }
  },

  nitro: {
    preset: 'cloudflare-module',
    cloudflare: {
      nodeCompat: false,
      deployConfig: false
    }
  },

  runtimeConfig: {
    superCoordinatorEmails: ''
  },

  devtools: { enabled: process.env.NUXT_DEVTOOLS_ENABLED !== 'false' },
  compatibilityDate: '2026-03-17'
})
