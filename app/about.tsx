import {ChevronRight} from "lucide-react";
import {l, type Lang} from "../lib/catalog";
import {whatsappLink} from "./whatsapp";

/** Compte Instagram de l'atelier, sans « @ ». Laisser vide pour masquer le lien. */
export const INSTAGRAM = "daniely_jewelry";

const address = {
  fr: "Rue Shoham 6, 4e étage, Ramat Gan",
  he: "רחוב שוהם 6, קומה 4, רמת גן",
  en: "6 Shoham St, 4th floor, Ramat Gan",
};

function promises(lang: Lang) {
  const t = (fr: string, he: string, en: string) => l(lang, fr, he, en);
  return [
    [t("Certificat IGI", "תעודת IGI", "IGI certificate"),
      t("Les pierres centrales sont accompagnées de leur rapport IGI, confirmé sur le devis.", "היהלומים המרכזיים מגיעים עם דוח IGI, המאושר בהצעת המחיר.", "Centre stones come with their IGI report, confirmed on the quotation.")],
    [t("Garantie de fabrication", "אחריות על הייצור", "Craftsmanship warranty"),
      t("Chaque bijou sorti de l’atelier est garanti contre les défauts de fabrication.", "כל תכשיט שיוצא מהאטלייה מגיע עם אחריות על פגמי ייצור.", "Every piece made in the atelier is guaranteed against manufacturing defects.")],
    [t("Fabriqué en 2 à 3 semaines", "מוכן תוך 2–3 שבועות", "Made in 2 to 3 weeks"),
      t("Votre bijou est réalisé à la commande, à votre taille. Le délai exact est confirmé sur le devis.", "התכשיט מיוצר בהזמנה אישית ובמידה שלכם. המועד המדויק מאושר בהצעת המחיר.", "Your piece is made to order, in your size. The exact timing is confirmed on the quotation.")],
    [t("Atelier à Ramat Gan", "אטלייה ברמת גן", "Atelier in Ramat Gan"),
      t("Venez voir les pierres et essayer les modèles, sur rendez-vous.", "מוזמנים לראות את האבנים ולמדוד דגמים, בתיאום מראש.", "Come and see the stones and try the designs, by appointment.")],
  ] as const;
}

/** Bandeau de confiance affiché sur l'accueil. */
export function TrustBand({lang}: {lang: Lang}) {
  const t = (fr: string, he: string, en: string) => l(lang, fr, he, en);
  return <section className="trust-band wrap" aria-label={t("Nos engagements", "ההתחייבויות שלנו", "Our commitments")}>
    {promises(lang).map(([title, body]) => <div key={title}><h3>{title}</h3><p>{body}</p></div>)}
    <a className="underline" href="#a-propos">{t("Découvrir l’atelier", "להכיר את האטלייה", "Meet the atelier")} <ChevronRight size={14}/></a>
  </section>;
}

/** Page « À propos » : histoire, engagements et visite de l'atelier. */
export default function About({lang}: {lang: Lang}) {
  const t = (fr: string, he: string, en: string) => l(lang, fr, he, en);
  const appointment = whatsappLink(t(
    "Bonjour DANIELY, j’aimerais prendre rendez-vous à l’atelier.",
    "שלום DANIELY, אשמח לקבוע פגישה באטלייה.",
    "Hello DANIELY, I would like to book an appointment at the atelier."));
  return <main className="wrap listing about">
    <div className="crumb"><a href="#accueil">{t("Accueil", "דף הבית", "Home")}</a><ChevronRight size={14}/>{t("À propos", "אודות", "About")}</div>
    <span className="eyebrow">DANIELY FINE JEWELRY</span>
    <h1>{t("Joailliers de père en fils", "צורפים מדור לדור", "Jewellers, father to son")}</h1>
    <div className="about-story">
      <p>{t(
        "La joaillerie est une histoire de famille. Mon grand-père était déjà bijoutier, puis mon père a pris la suite. J’ai grandi entre les établis, les pierres et les outils.",
        "התכשיטנות היא סיפור משפחתי. סבי היה צורף, ואחריו אבי המשיך את הדרך. גדלתי בין שולחנות עבודה, אבנים וכלים.",
        "Jewellery runs in the family. My grandfather was a jeweller, then my father followed. I grew up among workbenches, stones and tools.")}</p>
      <p>{t(
        "J’ai appris le sertissage en 2015 et travaillé pendant des années pour plusieurs maisons de joaillerie. Il y a un an, j’ai ouvert mon propre atelier à Ramat Gan, pour créer et fabriquer chaque bijou moi-même, du dessin au sertissage.",
        "למדתי שיבוץ ב־2015 ועבדתי שנים בכמה בתי תכשיטים. לפני שנה פתחתי אטלייה משלי ברמת גן, כדי לעצב ולייצר בעצמי כל תכשיט, מהשרטוט ועד השיבוץ.",
        "I learned stone setting in 2015 and spent years working for several jewellery houses. A year ago I opened my own atelier in Ramat Gan, to design and make every piece myself, from drawing to setting.")}</p>
      <h2>{t("Pourquoi des diamants de laboratoire ?", "למה יהלומי מעבדה?", "Why lab-grown diamonds?")}</h2>
      <p>{t(
        "Un diamant de laboratoire a la même composition, la même dureté et le même éclat qu’un diamant extrait de la terre. Son prix, en revanche, le rend accessible à tous. C’est ce qui me plaît : offrir un vrai bijou en or et diamants, fait main, sans qu’il soit réservé à quelques-uns.",
        "ליהלום מעבדה אותו הרכב, אותה קשיחות ואותו ברק כמו ליהלום שנכרה מהאדמה. המחיר שלו, לעומת זאת, הופך אותו לנגיש לכולם. זה מה שאני אוהב: להציע תכשיט אמיתי מזהב ויהלומים, בעבודת יד, שאינו שמור רק למעטים.",
        "A lab-grown diamond has the same composition, hardness and sparkle as a mined diamond. Its price, however, makes it accessible to everyone. That is what I love: offering a real handmade gold and diamond piece that is not reserved for the few.")}</p>
    </div>
    <h2 className="about-heading">{t("Nos engagements", "ההתחייבויות שלנו", "Our commitments")}</h2>
    <div className="trust-grid">{promises(lang).map(([title, body]) => <div key={title}><h3>{title}</h3><p>{body}</p></div>)}</div>
    <section className="about-visit">
      <h2>{t("Venir à l’atelier", "ביקור באטלייה", "Visit the atelier")}</h2>
      <p>{t("Sur rendez-vous uniquement.", "בתיאום מראש בלבד.", "By appointment only.")}</p>
      <p><b>{l(lang, address.fr, address.he, address.en)}</b></p>
      <div className="about-actions">
        <a className="darkbtn" href={appointment} target="_blank" rel="noopener noreferrer">{t("Prendre rendez-vous sur WhatsApp", "לקביעת פגישה בוואטסאפ", "Book on WhatsApp")}</a>
        {INSTAGRAM && <a className="underline" href={"https://www.instagram.com/" + INSTAGRAM + "/"} target="_blank" rel="noopener noreferrer">Instagram @{INSTAGRAM}</a>}
      </div>
    </section>
  </main>;
}
