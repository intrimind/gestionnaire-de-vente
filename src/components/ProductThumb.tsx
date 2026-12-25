import type { Product } from '../types';

interface ProductThumbProps {
  product: Pick<Product, 'name' | 'monogram' | 'accentTone' | 'category' | 'sku'>;
  size?: 'sm' | 'md';
  className?: string;
}

export function ProductThumb({ product, size = 'md', className = '' }: ProductThumbProps) {
  const dims =
    size === 'sm' ? 'h-9 w-9 text-xs rounded-md' : 'h-11 w-11 text-sm rounded-md';

  return (
    <div
      className={`flex shrink-0 items-center justify-center border border-line bg-surface-muted ${dims} ${className}`}
      aria-hidden="true"
    >
      <span
        className="font-mono font-semibold tracking-wider leading-none"
        style={{ color: product.accentTone }}
      >
        {product.monogram}
      </span>
    </div>
  );
}
