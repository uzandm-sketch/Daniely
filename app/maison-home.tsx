import {catName, l, publishedCategories, type Category, type Lang} from "../lib/catalog";
import {galleryPhoto} from "../lib/gallery";
import {roundSolitaireId} from "../lib/round-solitaire";
import {halfBandImage} from "../lib/half-band";
import StudioImage from "./studio-image";

export function MaisonHome({lang}: {lang: Lang}) {
  const t = (fr: string, he: string, en: string) => l(lang, fr, he, en);
  const collections: {category: Category; name: string; photo: string}[] = [
    {category: "plain", name: catName("plain", lang), photo: galleryPhoto("marquise-plain", "yellow", "front", 1)},
    {category: "pendant", name: catName("pendant", lang), photo: galleryPhoto("pendant-solitaire-emerald", "yellow", "front", 1)},
    {category: "ear", name: catName("ear",lang), photo: galleryPhoto("oval-stud-prong","yellow","front",1)},
    {category: "u-half", name: t("Alliances", "טבעות נישואין", "Wedding bands"), photo: halfBandImage()},
    {category: "chainbracelet", name: catName("chainbracelet", lang), photo: galleryPhoto("oval-chainhalo", "yellow", "front", 1)},
    {category: "necklace", name: catName("necklace", lang), photo: galleryPhoto("necklace-graduated-100","yellow","front")},
    {category: "tennis", name: catName("tennis", lang), photo: galleryPhoto("tennis-emerald-round","yellow","front")},
  ];

  const available = collections.filter(({category}) => publishedCategories.includes(category));
  const upcoming = collections.filter(({category}) => !publishedCategories.includes(category));

  return <>
    <section className="maison-hero">
      <img src="/images/maison/solitaire-rond-velours.webp?v=velours" fetchPriority="high" alt={t(
        "Solitaire rond en or jaune entre deux doigts, sur velours bordeaux",
        "סוליטר עגול בזהב צהוב בין שתי אצבעות על רקע קטיפה בצבע בורדו",
        "A yellow gold round solitaire held between two fingers over burgundy velvet"
      )}/>
      <div className="maison-hero-copy">
        <h1>{t("Le solitaire rond", "הסוליטר העגול", "The round solitaire")}</h1>
        <a className="maison-cta" href={`#piece/${roundSolitaireId}?gold=yellow&ct=1&size=54&view=front`}>
          {t("Personnaliser ma bague", "להתאמה אישית של הטבעת", "Personalise my ring")}
        </a>
      </div>
    </section>
    <section className="maison-collections" aria-labelledby="maison-collections-title">
      <h2 id="maison-collections-title">{t("Les collections", "הקולקציות", "The collections")}</h2>
      <div className="maison-grid">
        {available.map(({category, name, photo}) => (
          <a className="maison-tile" key={category} href={`#collection/${category}?view=studio`}>
            <StudioImage src={photo} loading="lazy" alt="" />
            <span className="maison-caption"><span>{name}</span></span>
          </a>
        ))}
      </div>
      {upcoming.length > 0 && <div className="maison-upcoming">
        <h3>{t("Bientôt", "בקרוב", "Coming soon")}</h3>
        <p>{upcoming.map(({name}) => name).join(" · ")}</p>
      </div>}
    </section>
  </>;
}
