// Печать «Готово» с номером документа — появляется с анимацией оттиска (docs/BRAND.md).
export function Stamp({ number, date }: { number: string; date: string }) {
  return (
    <svg viewBox="0 0 120 120" className="h-32 w-32 animate-stamp drop-shadow-sm" aria-label={`Готово, № ${number}`}>
      <defs>
        <path id="dx-stamp-arc" d="M 60 60 m -46 0 a 46 46 0 1 1 92 0" />
      </defs>
      <circle cx="60" cy="60" r="55" fill="rgb(255 255 255 / 0.55)" stroke="#2b4c7e" strokeWidth="3" />
      <circle cx="60" cy="60" r="44" fill="none" stroke="#2b4c7e" strokeWidth="1.2" />
      <text fontSize="10" fill="#2b4c7e" letterSpacing="2.4" fontWeight="600">
        <textPath href="#dx-stamp-arc" startOffset="50%" textAnchor="middle">
          DOXGENER · ГОТОВО
        </textPath>
      </text>
      <text x="60" y="66" textAnchor="middle" fontSize={number.length > 8 ? 12 : 15} fontWeight="700" fill="#2b4c7e">
        № {number}
      </text>
      <text x="60" y="81" textAnchor="middle" fontSize="8.5" fill="#2b4c7e">
        {date}
      </text>
    </svg>
  );
}
