import TextSection from './TextSection.jsx';
import ListSection from './ListSection.jsx';
import TableSection from './TableSection.jsx';
import ImageSection from './ImageSection.jsx';
import LinkSection from './LinkSection.jsx';
import MapSection from './MapSection.jsx';
import GallerySection from './GallerySection.jsx';
import ContactSection from './ContactSection.jsx';
import SitemapSection from './SitemapSection.jsx';
import VideoSection from './VideoSection.jsx';
import HeroSection from './HeroSection.jsx';
import StatsSection from './StatsSection.jsx';
import HighlightsSection from './HighlightsSection.jsx';
import SplitSection from './SplitSection.jsx';
import CardsSection from './CardsSection.jsx';
import CtaSection from './CtaSection.jsx';

// page_sections.section_type -> component
const COMPONENTS = {
  text: TextSection,
  list: ListSection,
  table: TableSection,
  image: ImageSection,
  link: LinkSection,
  map: MapSection,
  gallery: GallerySection,
  contact: ContactSection,
  sitemap: SitemapSection,
  video: VideoSection,
  hero: HeroSection,
  stats: StatsSection,
  highlights: HighlightsSection,
  split: SplitSection,
  cards: CardsSection,
  cta: CtaSection,
};

/** Types that draw their own full-width band instead of sitting in the content column. */
export const FULL_WIDTH_TYPES = new Set(['hero', 'stats', 'highlights', 'split', 'cards', 'cta']);

export default function SectionRenderer({ section, aside }) {
  const Component = COMPONENTS[section.type];
  if (!Component) {
    if (import.meta.env.DEV) console.warn(`Unknown section type "${section.type}"`, section);
    return null;
  }
  return <Component section={section} aside={aside} />;
}
