import type {Lang} from "../lib/catalog";

/** Numéro WhatsApp de l'atelier, au format international sans « + » ni espaces. */
export const WHATSAPP_NUMBER = "972587610605";

/** Lien wa.me qui ouvre WhatsApp avec un message déjà rédigé. */
export function whatsappLink(text: string) {
  return "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(text);
}

const greetings: Record<Lang, string> = {
  fr: "Bonjour DANIELY,",
  he: "שלום DANIELY,",
  en: "Hello DANIELY,",
};

/** Message court envoyé depuis le bouton flottant, avec l'adresse de la page consultée. */
export function pageMessage(lang: Lang, pageUrl: string, isProduct: boolean) {
  const body = {
    fr: isProduct ? "ce bijou m’intéresse, pouvez-vous me renseigner ?" : "j’aimerais avoir des renseignements sur vos bijoux.",
    he: isProduct ? "התכשיט הזה מעניין אותי, אשמח לפרטים." : "אשמח לקבל פרטים על התכשיטים שלכם.",
    en: isProduct ? "I’m interested in this piece, could you tell me more?" : "I’d like some information about your jewellery.",
  }[lang];
  return greetings[lang] + "\n" + body + (isProduct ? "\n" + pageUrl : "");
}

/** Message de commande construit à partir du panier. */
export function bagMessage(lang: Lang, lines: readonly string[], total: string) {
  const intro = {
    fr: "je souhaite commander la sélection suivante :",
    he: "אני מעוניין/ת להזמין את הבחירה הבאה:",
    en: "I would like to order the following selection:",
  }[lang];
  const totalLabel = {fr: "Total", he: "סה״כ", en: "Total"}[lang];
  const outro = {
    fr: "Merci de me confirmer le prix, le délai et la livraison.",
    he: "אשמח לאישור המחיר, המועד והמשלוח.",
    en: "Please confirm the price, timing and delivery.",
  }[lang];
  return [greetings[lang], intro, "", ...lines, "", totalLabel + " : " + total, "", outro].join("\n");
}
