import RichText from '../RichText.jsx';
import Heading from './Heading.jsx';

export default function TextSection({ section }) {
  return (
    <section>
      <Heading heading={section.heading} subheading={section.subheading} />
      <RichText text={section.body} className="text-[16px] leading-8" />
    </section>
  );
}
