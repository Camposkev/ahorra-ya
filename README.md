# Ahorra Ya!

Aplicación web instalable (PWA) de finanzas personales, en español y pensada para
Android. Registra ingresos, gastos y transferencias, organiza tus cuentas y
categorías, controla presupuestos mensuales, gestiona pagos recurrentes y exporta
tus datos.

**Tus datos se quedan en tu teléfono.** No hay servidor, no hay login y no se
conecta a bancos. GitHub Pages solo aloja el código de la aplicación.

## Funciones

- Registro rápido de ingresos, gastos y transferencias entre cuentas.
- Cuentas propias (efectivo, banco, tarjeta, ahorros) con saldo inicial.
- Categorías personalizadas con icono y color.
- Presupuestos mensuales por categoría, con progreso y copia del mes anterior.
- Recurrentes con aviso y confirmación (sueldo, alquiler, suscripciones, etc.).
- Inicio con saldo total, resumen del mes, gráfico por categoría y últimos movimientos.
- Informes por periodo (mes, mes anterior, 3 meses, año o rango personalizado).
- Exportación a CSV, Excel (.xlsx) y PDF; respaldo y restauración en JSON.
- En Android, los archivos se pueden compartir por WhatsApp, correo o Drive.
- Funciona sin internet una vez instalada y se instala desde Chrome.

## Requisitos

- Node.js 20 o superior y npm.
- Para publicar: una cuenta de GitHub.

## Desarrollo local

```bash
npm install
npm run dev
```

Abre `http://localhost:5173`. En el celular, dentro de la misma red Wi-Fi, puedes
abrir la dirección que muestra Vite al iniciar (por ejemplo
`http://192.168.1.20:5173`).

## Construir y probar la versión de producción

```bash
npm run build
npm run preview
```

## Publicar en GitHub Pages

El proyecto incluye el flujo de trabajo `.github/workflows/deploy.yml`, que
construye y publica la app automáticamente.

1. Crea un repositorio en GitHub llamado, por ejemplo, `ahorra-ya`.
2. Sube el código:

   ```bash
   git init
   git add .
   git commit -m "Ahorra Ya! PWA de finanzas personales"
   git branch -M main
   git remote add origin https://github.com/TU-USUARIO/ahorra-ya.git
   git push -u origin main
   ```

3. En GitHub entra a **Settings → Pages** y en **Build and deployment** elige
   **GitHub Actions**.
4. Cada push a `main` publicará la app en
   `https://TU-USUARIO.github.io/ahorra-ya/`.
5. La primera vez que publiques, entra a la pestaña **Actions** para ver el
   progreso.

El flujo de trabajo construye con la ruta base correcta según el nombre del
repositorio. Si construyes manualmente para GitHub Pages:

```bash
# PowerShell
$env:VITE_BASE="/ahorra-ya/"
npm run build
```

El resultado queda en `dist/`.

> El repositorio debe ser público en el plan gratuito de GitHub Pages. El código
> no contiene datos financieros: los datos se guardan únicamente en el navegador
> del teléfono.

## Instalar en Android

1. Abre la URL de GitHub Pages en **Chrome**.
2. Toca el menú **⋮** y elige **Instalar aplicación** o **Añadir a pantalla de
   inicio**.
3. Confirma. Aparecerá un icono de Ahorra Ya! como cualquier otra app.

La app queda instalada en modo independiente y funciona sin conexión. La primera
carga sí necesita internet.

## Respaldos y exportaciones

- **CSV:** movimientos del periodo con fecha, tipo, categoría, cuenta, monto, nota
  y transferencia. Se genera con BOM UTF-8 para Excel.
- **Excel (.xlsx):** hojas de Movimientos, Resumen, Presupuestos y Cuentas.
- **PDF:** reporte del periodo con totales, gastos por categoría, gráfico y
  movimientos.
- **JSON:** respaldo completo de cuentas, categorías, movimientos, presupuestos,
  recurrentes y ajustes. Se restaura desde **Ajustes → Datos y respaldo**.
- **Compartir:** en Android se abre el menú del sistema para enviar el archivo por
  WhatsApp, correo o Drive. En escritorio se descarga.

Los datos viven en IndexedDB del navegador. Si borras los datos del sitio,
desinstalas la app o cambias de teléfono, se pierden. Por eso conviene exportar un
respaldo JSON con frecuencia; Ajustes muestra la fecha del último respaldo.

## Estructura del proyecto

```text
ahorra-ya/
├─ public/                  Logo e iconos de la PWA
├─ src/
│  ├─ components/           Layout, navegación, modales y gráficos
│  ├─ context/              Avisos y modal global de movimientos
│  ├─ db/                   Dexie (IndexedDB), tipos y datos iniciales
│  ├─ hooks/                Instalación de la PWA
│  ├─ lib/                  Fechas, dinero, análisis, exportaciones y compartir
│  ├─ pages/                Inicio, Movimientos, Presupuesto, Informes, Ajustes
│  ├─ App.tsx
│  ├─ index.css
│  └─ main.tsx
├─ .github/workflows/       Publicación automática en GitHub Pages
├─ vite.config.ts           Vite + PWA (manifest y service worker)
└─ README.md
```

## Notas técnicas

- React + TypeScript + Vite.
- Dexie sobre IndexedDB. Los montos se guardan en centavos (enteros) para evitar
  errores de redondeo.
- Chart.js para gráficos, SheetJS para Excel, jsPDF + AutoTable para PDF.
- `vite-plugin-pwa` para manifest, service worker y funcionamiento offline.
- React Router con `HashRouter` para que las rutas funcionen en GitHub Pages.
- Los datos iniciales incluyen cuentas (Efectivo, Cuenta bancaria, Ahorros) y
  categorías de gastos e ingresos, que puedes editar.

## Más adelante: APK con Capacitor

La app está preparada para envolverse como APK sin reescribir la lógica. El camino
resumido es:

```bash
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Ahorra Ya!" com.ahorraya.app --web-dir dist
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

Desde Android Studio se genera el APK firmado y se instala en el teléfono. Para
compartir archivos dentro del APK habrá que añadir los plugins de Capacitor
(`@capacitor/filesystem` y `@capacitor/share`) y adaptar la capa de exportación.
Esto queda fuera de la primera entrega.

## Limitaciones conocidas de la primera versión

- Un solo usuario y un solo dispositivo; sin sincronización en la nube.
- Sin conexión bancaria automática.
- Las notificaciones de recurrentes aparecen al abrir la app, no en segundo plano.
- El PDF no incluye el logo como imagen, solo el texto de la marca.
- Cambiar de dominio o de carpeta de publicación cambia el origen del navegador y
  los datos locales no se migran solos: exporta e importa el respaldo JSON.
