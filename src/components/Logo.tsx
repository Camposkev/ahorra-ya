export default function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      role="img"
      aria-label="Ahorra Ya!"
    >
      <defs>
        <linearGradient id="ahorra-logo-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22a06b" />
          <stop offset="1" stopColor="#0f5c37" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="url(#ahorra-logo-gradient)" />
      <rect
        x="108"
        y="152"
        width="296"
        height="224"
        rx="48"
        fill="#ffffff"
        opacity="0.97"
      />
      <path
        d="M108 200h296v-16c0-31-25-56-56-56H164c-31 0-56 25-56 56v16z"
        fill="#dff3e7"
      />
      <path
        d="M302 256h74v80h-74c-22 0-40-18-40-40s18-40 40-40z"
        fill="#16794a"
      />
      <circle cx="326" cy="296" r="11" fill="#f2b544" />
    </svg>
  );
}
