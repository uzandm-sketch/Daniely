import {roundHaloPendant, roundHaloWeights} from "../lib/round-halo-pendants";
import {isTrilogy, trilogyDetails} from "../lib/emerald-trilogy";
import {duoPendantId, l, solitaireDimensions, totalWeight, type Lang, type Product} from "../lib/catalog";

type ChoiceProps = {
  legend: string;
  values: number[];
  selected: number | null;
  label: (value: number) => string;
  detail?: (value: number) => string | undefined;
  onChange: (value: number) => void;
};

export function DiamondChoices({legend, values, selected, label, detail, onChange}: ChoiceProps) {
  return <fieldset className="diamond-picker">
    <legend>{legend}</legend>
    <div className="diamond-choices" style={{gridTemplateColumns: `repeat(${Math.min(5, values.length)}, minmax(0, 1fr))`}}>
      {values.map(value => {
        const subtitle = detail?.(value);
        return <button type="button" key={value} aria-pressed={selected === value} onClick={() => onChange(value)}>
          <bdi>{label(value)}</bdi>
          {subtitle && <small><bdi dir="ltr">{subtitle}</bdi></small>}
        </button>;
      })}
    </div>
  </fieldset>;
}

export default function CaratPicker({product, ct, lang, onChange, values = roundHaloPendant(product.id) ? roundHaloWeights : product.ct}: {
  product: Product; ct: number | null; lang: Lang; onChange: (ct: number) => void;
  values?: number[];
}) {
  if (!values.length) return null;
  const trilogy = isTrilogy(product.id);
  const legend = product.id===duoPendantId ? l(lang,"Deux diamants · poids total","שני יהלומים · משקל כולל","Two diamonds · total weight") : trilogy ? l(lang,"Diamant central","יהלום מרכזי","Centre diamond") : product.stud ? l(lang, "Diamants de laboratoire · par pierre", "יהלומי מעבדה · לכל אבן", "Lab-grown diamonds · per stone")
    : totalWeight(product) ? l(lang, "Diamants de laboratoire · poids total", "יהלומי מעבדה · משקל כולל", "Lab-grown diamonds · total weight")
    : l(lang, "Diamant de laboratoire", "יהלום מעבדה", "Lab-grown diamond");
  return <><DiamondChoices legend={legend} values={values} selected={ct} onChange={onChange}
    label={value => value.toLocaleString(lang) + " ct"}
    detail={value => solitaireDimensions(product.id, value, lang)}/>
    {trilogy && <p style={{margin:"0.4rem 0", fontSize:"0.9rem"}} aria-live="polite">{trilogyDetails(ct,lang,product.id)}</p>}
  </>;
}
