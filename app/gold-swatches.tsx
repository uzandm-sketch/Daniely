import {golds, l, local, type Lang} from "../lib/catalog";

type Props = {
  gold: string;
  lang: Lang;
  className: string;
  onChange: (gold: string) => void;
};

export default function GoldSwatches({gold, lang, className, onChange}: Props) {
  return <div className={className + " swatches"} role="group"
    aria-label={l(lang, "Couleur d’or", "גוון הזהב", "Gold colour")}>
    {golds.map(([value, ...names]) => {
      const name = local(names, lang);
      return <button key={value} type="button" className={value + (gold === value ? " on" : "")}
        title={name} aria-label={name} aria-pressed={gold === value} onClick={() => onChange(value)}/>;
    })}
  </div>;
}
