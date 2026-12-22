export default function BrandLogo({ className = '', alt = 'CampusFlow logo' }) {
  return <img src="/campusflow-logo-square.png" alt={alt} width="96" height="96" loading="eager" decoding="async" className={`block h-full w-full object-contain ${className}`} />;
}
