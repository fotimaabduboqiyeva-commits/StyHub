import { Camera, Cpu, Flower2, Gem, Palette, Plane, Shirt, Sofa, Sparkles, UtensilsCrossed } from 'lucide-react'

const ICONS = {
  fashion: Shirt,
  interior: Sofa,
  beauty: Sparkles,
  art: Palette,
  travel: Plane,
  food: UtensilsCrossed,
  technology: Cpu,
  lifestyle: Flower2,
  photography: Camera,
  accessories: Gem,
}

export default function CategoryIcon({ name, ...props }) {
  const Icon = ICONS[name] || Sparkles
  return <Icon aria-hidden="true" {...props} />
}
