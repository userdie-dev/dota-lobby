import { createApp } from 'vue'
import PrimeVue from 'primevue/config'
import Aura from '@primeuix/themes/aura'
import { definePreset } from '@primeuix/themes'
import App from './App.vue'
import './style.css'

const AppTheme = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#ecfeff', 100: '#cffafe', 200: '#a5f3fc', 300: '#67e8f9',
      400: '#22d3ee', 500: '#06b6d4', 600: '#0891b2', 700: '#0e7490',
      800: '#155e75', 900: '#164e63', 950: '#083344',
      color: '#22d3ee', contrastColor: '#030712', hoverColor: '#67e8f9', activeColor: '#a5f3fc'
    },
    focusRing: { shadow: '0 0 0 0.2rem rgba(34, 211, 238, 0.2)' },
    surface: {
      0: '#ffffff', 50: '#f9fafb', 100: '#f3f4f6', 200: '#e5e7eb',
      300: '#d1d5db', 400: '#9ca3af', 500: '#6b7280', 600: '#4b5563',
      700: '#374151', 800: '#1f2937', 900: '#1f2937', 950: '#111827'
    },
    text: { color: 'rgba(255, 255, 255, 0.87)', mutedColor: 'rgba(255, 255, 255, 0.6)' },
    content: { background: '#1f2937', borderColor: 'rgba(255, 255, 255, 0.1)', hoverBackground: 'rgba(255, 255, 255, 0.03)' },
    highlight: { background: 'rgba(34, 211, 238, 0.16)', color: 'rgba(255, 255, 255, 0.87)' }
  }
})

createApp(App).use(PrimeVue, {
  theme: { preset: AppTheme, options: { darkModeSelector: '.app-dark' } },
  locale: {
    firstDayOfWeek: 1,
    dayNames: ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'],
    dayNamesShort: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
    dayNamesMin: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
    monthNames: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
    monthNamesShort: ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'],
    today: 'Сегодня',
    clear: 'Очистить'
  }
}).mount('#app')
