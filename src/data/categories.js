// Plain data only (no React imports) so Node scripts can import it too.
export const CATEGORIES = [
  { slug: 'fashion', name: 'Fashion', icon: 'fashion', tagline: 'Outfits, silhouettes and everyday style.' },
  { slug: 'interior-design', name: 'Interior Design', icon: 'interior', tagline: 'Calm bedrooms, warm living rooms, lovely light.' },
  { slug: 'beauty', name: 'Beauty', icon: 'beauty', tagline: 'Makeup, skincare and rituals worth keeping.' },
  { slug: 'art-design', name: 'Art & Design', icon: 'art', tagline: 'Paint, clay, colour and the places that hold them.' },
  { slug: 'travel', name: 'Travel', icon: 'travel', tagline: 'Coastlines, old streets and faraway skylines.' },
  { slug: 'food', name: 'Food', icon: 'food', tagline: 'Slow breakfasts, bright bowls and sweet things.' },
  { slug: 'technology', name: 'Technology', icon: 'technology', tagline: 'Desk setups, devices and what comes next.' },
  { slug: 'lifestyle', name: 'Lifestyle', icon: 'lifestyle', tagline: 'Flowers, books, movement and good company.' },
  { slug: 'photography', name: 'Photography', icon: 'photography', tagline: 'Cameras, landscapes and quiet frames.' },
  { slug: 'accessories', name: 'Accessories', icon: 'accessories', tagline: 'Bags, jewellery, watches and shoes.' },
]

export const categoryBySlug = (slug) => CATEGORIES.find((c) => c.slug === slug) || null
