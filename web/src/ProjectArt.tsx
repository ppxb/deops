function Building({ left, top, width, height }: { left: number; top: number; width: number; height: number }) {
  const depth = width / 2
  return (
    <g transform={`translate(${left} ${top})`}>
      <g transform={`skewY(26.565)`}>
        <rect x={-width} width={width} height={height} y={depth} fill="url(#lit)" />
        {Array.from({ length: Math.floor((height - 6) / 8) }, (_, row) => (
          <rect key={row} x={-width + 4} y={depth + 5 + row * 8} width={width - 8} height="4" rx="1" fill="#74b7ff" />
        ))}
      </g>
      <g transform="skewY(-26.565)">
        <rect width={width} height={height} y={depth} fill="url(#shade)" />
        {Array.from({ length: Math.floor((width - 4) / 7) }, (_, col) => (
          <rect key={col} x={4 + col * 7} y={depth + 5} width="4" height={height - 9} fill="#256bea" opacity=".75" />
        ))}
      </g>
      <path d={`M0 -${depth} l${width} ${depth} -${width} ${depth} -${width} -${depth}z`} fill="white" />
      <path
        d={`M0 -${depth - 4} l${width - 8} ${depth - 4} -${width - 8} ${depth - 4} -${width - 8} -${depth - 4}z`}
        fill="#d2ebff"
      />
    </g>
  )
}

function Rack({ left, top, rows }: { left: number; top: number; rows: number }) {
  return (
    <g transform={`translate(${left} ${top})`}>
      {Array.from({ length: rows }, (_, index) => (
        <g key={index} transform={`translate(0 ${-index * 18})`}>
          <path d="M-33 0 0 16 33 0v15L0 32l-33-17z" fill="#664ad4" stroke="#c9bfff" />
          <path d="M-33 0 0 16v16l-33-17z" fill="url(#rack)" />
          <path d="M-33 0 0-16 33 0 0 16z" fill="#fafaff" />
          <path d="M-24 0 0-12 24 0 0 12z" fill="#dfd9ff" />
          <path d="M-27 10l13 6" stroke="#6b60e7" strokeWidth="3" strokeLinecap="round" />
          <circle cx="-7" cy="20" r="2" fill="#fff" />
          <path d="M6 21 26 11" stroke="#a899ff" strokeWidth="3" strokeLinecap="round" />
        </g>
      ))}
    </g>
  )
}

export function ProjectArt({ campus, className }: { campus: boolean; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 260 150" aria-hidden="true">
      <defs>
        {campus ? (
          <>
            <linearGradient id="lit">
              <stop stopColor="#c9e5ff" />
              <stop offset="1" stopColor="#f5fbff" />
            </linearGradient>
            <linearGradient id="shade" x2=".35" y2="1">
              <stop stopColor="#82c6ff" />
              <stop offset="1" stopColor="#3078fb" />
            </linearGradient>
          </>
        ) : (
          <linearGradient id="rack" x2=".1" y2="1">
            <stop stopColor="#e4deff" />
            <stop offset="1" stopColor="#a095ff" />
          </linearGradient>
        )}
      </defs>
      <g stroke="currentColor" strokeWidth="1" fill="none" opacity=".32">
        <path d="M5 128 219 21h41M0 97h34l56-28V37M26 150 260 33M96 150l164-82M159 150l101-50M36 58l184 92M99 56l161 80M140 39l120 60M184 17l76 38" />
        <circle cx="90" cy="33" r="4" />
        <circle cx="184" cy="17" r="3" />
        <circle cx="36" cy="58" r="3" />
      </g>
      <path d="M40 102 151 47 244 93 134 149Z" fill="currentColor" opacity=".26" />
      <path d="M40 97 151 42 244 88 134 144Z" fill="white" opacity=".92" />
      <path d="M54 97 151 49 230 88 134 137Z" fill="currentColor" opacity=".18" />
      {campus ? (
        <>
          <Building left={149} top={28} width={32} height={63} />
          <Building left={193} top={64} width={22} height={29} />
          <Building left={103} top={56} width={26} height={44} />
          <Building left={150} top={88} width={24} height={27} />
          {[
            [67, 99],
            [90, 111],
            [119, 124],
            [183, 108],
            [207, 99],
            [222, 89]
          ].map(([left, top]) => (
            <g key={left} transform={`translate(${left} ${top})`}>
              <ellipse rx="8" ry="3" fill="#a6ceff" />
              <path d="M0 0v-9" stroke="#3b83d7" strokeWidth="2" />
              <ellipse cy="-12" rx="6" ry="10" fill="url(#shade)" />
            </g>
          ))}
        </>
      ) : (
        <>
          <path d="M70 95l57 28 79-40M196 105l-26-13" fill="none" stroke="#9586fe" strokeWidth="2" />
          <Rack left={111} top={65} rows={3} />
          <Rack left={181} top={58} rows={2} />
          <Rack left={149} top={92} rows={2} />
          {[
            [73, 95],
            [100, 114],
            [196, 105],
            [222, 85]
          ].map(([left, top]) => (
            <g key={left} transform={`translate(${left} ${top})`}>
              <path d="M-9 -9 0-14 9-9v10L0 6l-9-5z" fill="#a999ff" />
              <path d="M0-4 9-9V1L0 6Z" fill="#7362de" />
              <path d="M-9-9 0-14 9-9 0-4z" fill="white" />
            </g>
          ))}
        </>
      )}
    </svg>
  )
}
