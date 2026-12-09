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

function services(lang: Lang) {
  const t = (fr: string, he: string, en: string) => l(lang, fr, he, en);
  return [
    [t("Paiement", "תשלום", "Payment"),
      t("Virement bancaire instantané (העברת זהב), carte bancaire jusqu’à 12 paiements, ou espèces dans la limite autorisée par la loi.",
        "העברה בנקאית מיידית (העברת זהב), כרטיס אשראי עד 12 תשלומים, או מזומן עד לסכום המותר בחוק.",
        "Instant bank transfer, credit card in up to 12 instalments, or cash within the legal limit.")],
    [t("Livraison", "משלוח", "Delivery"),
      t("Livraison par coursier partout en Israël, envoi possible à l’étranger, ou retrait à l’atelier sur rendez-vous.",
        "משלוח עם שליח לכל הארץ, אפשרות למשלוח לחו״ל, או איסוף מהאטלייה בתיאום מראש.",
        "Courier delivery anywhere in Israel, international shipping available, or collection from the atelier by appointment.")],
    [t("Mise à taille", "התאמת מידה", "Resizing"),
      t("Offerte jusqu’à 3 tailles. Au-delà, elle est faite sur devis.",
        "ללא עלות עד 3 מידות. מעבר לכך, לפי הצעת מחיר.",
        "Free up to 3 sizes. Beyond that, it is quoted separately.")],
    [t("Entretien", "תחזוקה", "Care"),
      t("Nettoyage et contrôle des griffes offerts pour les bijoux DANIELY, à l’atelier sur rendez-vous.",
        "ניקוי ובדיקת שיניים ללא עלות לתכשיטי DANIELY, באטלייה בתיאום מראש.",
        "Free cleaning and prong checks for DANIELY pieces, at the atelier by appointment.")],
  ] as const;
}

function faq(lang: Lang) {
  const t = (fr: string, he: string, en: string) => l(lang, fr, he, en);
  return [
    [t("Quelle différence entre un diamant de laboratoire et un diamant naturel ?", "מה ההבדל בין יהלום מעבדה ליהלום טבעי?", "What is the difference between a lab-grown and a natural diamond?"),
      t("Aucune à l’œil nu ni en laboratoire de gemmologie : c’est du carbone pur cristallisé, avec la même dureté et le même éclat. Seule l’origine change, et le prix est bien plus accessible.",
        "אין הבדל לעין או בבדיקה גמולוגית: זהו פחמן טהור מגובש, באותה קשיחות ובאותו ברק. רק המקור שונה, והמחיר נגיש הרבה יותר.",
        "None to the eye or in a gemmological lab: it is pure crystallised carbon with the same hardness and sparkle. Only the origin differs, and the price is far more accessible.")],
    [t("À quoi sert le certificat IGI ?", "למה משמשת תעודת IGI?", "What is the IGI certificate for?"),
      t("L’IGI est un laboratoire indépendant qui mesure et décrit la pierre : poids, couleur, pureté, taille. Le rapport prouve que vous recevez exactement le diamant annoncé.",
        "IGI היא מעבדה בלתי תלויה שמודדת ומתארת את האבן: משקל, צבע, ניקיון וחיתוך. הדוח מוכיח שאתם מקבלים בדיוק את היהלום שהוצע.",
        "IGI is an independent laboratory that measures and grades the stone: weight, colour, clarity and cut. The report proves you receive exactly the diamond described.")],
    [t("Comment connaître ma taille de bague ?", "איך יודעים מה מידת הטבעת שלי?", "How do I find my ring size?"),
      t("Consultez le guide de l’atelier, ou venez la mesurer sur rendez-vous. Pas d’inquiétude : la mise à taille est offerte jusqu’à 3 tailles.",
        "עיינו במדריך האטלייה, או בואו למדוד בתיאום מראש. אין סיבה לדאגה: התאמת מידה ללא עלות עד 3 מידות.",
        "See the atelier guide, or come and have it measured by appointment. No worries: resizing is free up to 3 sizes.")],
    [t("Combien de temps faut-il pour recevoir mon bijou ?", "כמה זמן לוקח לקבל את התכשיט?", "How long until I receive my piece?"),
      t("En général 2 à 3 semaines de fabrication, puis la livraison. Le délai exact est confirmé sur le devis.",
        "בדרך כלל 2–3 שבועות ייצור, ואחר כך המשלוח. המועד המדויק מאושר בהצעת המחיר.",
        "Usually 2 to 3 weeks of making, then delivery. The exact timing is confirmed on the quotation.")],
    [t("Puis-je payer en plusieurs fois ?", "אפשר לשלם בתשלומים?", "Can I pay in instalments?"),
      t("Oui, jusqu’à 12 paiements par carte bancaire.", "כן, עד 12 תשלומים בכרטיס אשראי.", "Yes, up to 12 instalments by credit card.")],
    [t("Un diamant de laboratoire perd-il son éclat avec le temps ?", "האם יהלום מעבדה מאבד מהברק שלו עם הזמן?", "Does a lab-grown diamond lose its sparkle over time?"),
      t("Non. C’est un vrai diamant : il ne ternit pas et ne change pas de couleur. Un nettoyage de temps en temps lui rend tout son feu, comme pour un diamant naturel.",
        "לא. זהו יהלום אמיתי: הוא לא דוהה ולא משנה צבע. ניקוי מדי פעם מחזיר לו את מלוא הברק, בדיוק כמו ליהלום טבעי.",
        "No. It is a real diamond: it does not dull or change colour. An occasional clean restores its full fire, just like a natural diamond.")],
    [t("Or 14 ou 18 carats : lequel choisir ?", "זהב 14 או 18 קראט: מה לבחור?", "14 or 18 karat gold: which should I choose?"),
      t("L’or 18 carats contient plus d’or pur : sa couleur est plus riche, surtout en jaune. L’or 14 carats est un peu plus dur et plus abordable, idéal pour un bijou porté tous les jours.",
        "בזהב 18 קראט יש יותר זהב טהור: הגוון עשיר יותר, במיוחד בזהב צהוב. זהב 14 קראט מעט קשיח יותר ומשתלם יותר, מושלם לתכשיט ליום־יום.",
        "18 karat gold contains more pure gold, so its colour is richer, especially in yellow. 14 karat is slightly harder and more affordable, ideal for everyday wear.")],
    [t("Puis-je créer un bijou sur mesure ?", "אפשר לעצב תכשיט בהזמנה אישית?", "Can I have a custom piece made?"),
      t("Oui. Composez votre bague avec le créateur du site, ou envoyez-nous une photo de votre idée sur WhatsApp : l’atelier vous propose un dessin et un devis.",
        "כן. הרכיבו את הטבעת שלכם בכלי העיצוב באתר, או שלחו לנו תמונה של הרעיון בוואטסאפ: האטלייה יציע לכם סקיצה והצעת מחיר.",
        "Yes. Design your ring with the site’s creator, or send us a photo of your idea on WhatsApp: the atelier will suggest a sketch and a quotation.")],
    [t("Livrez-vous à l’étranger ?", "אתם שולחים לחו״ל?", "Do you ship abroad?"),
      t("Oui. Écrivez-nous sur WhatsApp pour connaître les conditions d’envoi vers votre pays.", "כן. כתבו לנו בוואטסאפ לפרטים על משלוח למדינה שלכם.", "Yes. Message us on WhatsApp for shipping details to your country.")],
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
        "La joaillerie est une histoire de famille. Mon grand-père était déjà bijoutier. Mon père a commencé comme joaillier-orfèvre, à fabriquer lui-même ses bijoux, avant de devenir grossiste. J’ai grandi avec les bijoux autour de moi.",
        "התכשיטנות היא סיפור משפחתי. סבי היה צורף. אבי התחיל כצורף ויצר בעצמו את התכשיטים שלו, ובהמשך הפך לסיטונאי. גדלתי כשתכשיטים סביבי.",
        "Jewellery runs in the family. My grandfather was a jeweller. My father started out as a goldsmith, making his own pieces, before becoming a wholesaler. I grew up surrounded by jewellery.")}</p>
      <p>{t(
        "J’ai appris le sertissage en 2015 et travaillé pendant des années pour plusieurs maisons de joaillerie. En 2025, j’ai ouvert mon propre atelier à Ramat Gan, pour créer et fabriquer chaque bijou moi-même, du dessin au sertissage.",
        "למדתי שיבוץ ב־2015 ועבדתי שנים בכמה בתי תכשיטים. ב־2025 פתחתי אטלייה משלי ברמת גן, כדי לעצב ולייצר בעצמי כל תכשיט, מהשרטוט ועד השיבוץ.",
        "I learned stone setting in 2015 and spent years working for several jewellery houses. In 2025 I opened my own atelier in Ramat Gan, to design and make every piece myself, from drawing to setting.")}</p>
      <h2>{t("Pourquoi des diamants de laboratoire ?", "למה יהלומי מעבדה?", "Why lab-grown diamonds?")}</h2>
      <p>{t(
        "Un diamant de laboratoire a la même composition, la même dureté et le même éclat qu’un diamant extrait de la terre. Son prix, en revanche, le rend accessible à tous. C’est ce qui me plaît : offrir un vrai bijou en or et diamants, fait main, sans qu’il soit réservé à quelques-uns.",
        "ליהלום מעבדה אותו הרכב, אותה קשיחות ואותו ברק כמו ליהלום שנכרה מהאדמה. המחיר שלו, לעומת זאת, הופך אותו לנגיש לכולם. זה מה שאני אוהב: להציע תכשיט אמיתי מזהב ויהלומים, בעבודת יד, שאינו שמור רק למעטים.",
        "A lab-grown diamond has the same composition, hardness and sparkle as a mined diamond. Its price, however, makes it accessible to everyone. That is what I love: offering a real handmade gold and diamond piece that is not reserved for the few.")}</p>
    </div>
    <h2 className="about-heading">{t("Nos engagements", "ההתחייבויות שלנו", "Our commitments")}</h2>
    <div className="trust-grid">{promises(lang).map(([title, body]) => <div key={title}><h3>{title}</h3><p>{body}</p></div>)}</div>
    <h2 className="about-heading">{t("Paiement, livraison et après-vente", "תשלום, משלוח ושירות", "Payment, delivery and aftercare")}</h2>
    <div className="trust-grid">{services(lang).map(([title, body]) => <div key={title}><h3>{title}</h3><p>{body}</p></div>)}</div>
    <h2 className="about-heading">{t("Questions fréquentes", "שאלות נפוצות", "Frequently asked questions")}</h2>
    <div className="about-faq">{faq(lang).map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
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
