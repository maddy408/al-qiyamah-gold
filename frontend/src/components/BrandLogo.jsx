import logoSrc from '../assets/images/logo.jpg'

/**
 * Centralized brand logo component. Preserves original aspect ratio
 * (`h-auto object-contain`) across UI screens and print templates.
 */
export default function BrandLogo({ className = 'w-24', alt = 'Al Qiyamah Gold' }) {
  return (
    <img
      src={logoSrc}
      alt={alt}
      className={`h-auto object-contain ${className}`}
    />
  )
}
