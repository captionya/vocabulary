import { useEffect, useState } from 'preact/hooks'
import { S, fmt } from './strings.js'
import { BackIcon, ChevronIcon } from './Icons.jsx'
import { toUiError } from './uiError.js'
import { loadStats, STATS_WEEKS } from './stats.js'
import './stats.css'

function monthDay(date) {
  const [, m, d] = String(date).split('-').map(Number)
  return fmt(S.statsDateMd, { m: String(m), d: String(d) })
}

function shortDay(date) {
  const [, m, d] = String(date).split('-').map(Number)
  return fmt(S.statsDateShort, { m: String(m), d: String(d) })
}

export function Stats({ onClose }) {
  const [data, setData] = useState(null)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)
  const [selected, setSelected] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let alive = true
    setStatus('loading')
    setError(null)
    loadStats()
      .then((next) => {
        if (!alive) return
        setData(next)
        setSelected(next.today)
        setStatus('ready')
      })
      .catch((e) => {
        if (!alive) return
        setError(toUiError(e, S.statsLoadFailed))
        setStatus('error')
      })
    return () => { alive = false }
  }, [reload])

  const selectedCell = data ? data.heatmap.cells.find((cell) => cell.date === selected) : null
  const maxForecast = data ? Math.max(1, ...data.forecast.map((day) => day.count)) : 1
  const selectableCells = data ? data.heatmap.cells.filter((cell) => !cell.future) : []
  const selectedIndex = selectableCells.findIndex((cell) => cell.date === selected)
  const hasForecast = data ? data.forecast.some((day) => day.count > 0) : false

  function stepDay(delta) {
    if (selectedIndex < 0) return
    const next = selectableCells[selectedIndex + delta]
    if (next) setSelected(next.date)
  }

  return (
    <div class="stats-screen" role="dialog" aria-modal="true" aria-labelledby="stats-title">
      <div class="header stats-header">
        <button type="button" class="icon-btn stats-back" aria-label={S.reviewBack} title={S.reviewBack} onClick={onClose}>
          <BackIcon />
        </button>
        <span class="header__title stats-header__title" id="stats-title">{S.statsTitle}</span>
        <span class="icon-btn" aria-hidden="true" />
      </div>

      <div class="content stats-content">
        {status === 'loading' && <div class="stats-loading">{S.statsLoading}</div>}

        {status === 'error' && (
          <div class="stats-error">
            <span>{error?.text || S.statsLoadFailed}</span>
            <button type="button" class="stats-retry" onClick={() => setReload((n) => n + 1)}>{S.refresh}</button>
            {error?.detail && (
              <details class="stats-detail">
                <summary>{S.showDetail}</summary>
                <pre>{error.detail}</pre>
              </details>
            )}
          </div>
        )}

        {status === 'ready' && data && (
          <>
            <div class="stats-grid">
              <div class="stats-card">
                <span class="stats-card__label">{S.statsToday}</span>
                <span class="stats-card__value"><span class="stats-card__num">{data.todayCount}</span><span class="stats-card__unit">{S.statsWordUnit}</span></span>
              </div>
              <div class="stats-card">
                <span class="stats-card__label">{S.statsCurrentStreak}</span>
                <span class="stats-card__value"><span class="stats-card__num">{data.currentStreak}</span><span class="stats-card__unit">{S.statsDayUnit}</span></span>
              </div>
              <div class="stats-card">
                <span class="stats-card__label">{S.statsLongestStreak}</span>
                <span class="stats-card__value"><span class="stats-card__num">{data.longestStreak}</span><span class="stats-card__unit">{S.statsDayUnit}</span></span>
              </div>
              <div class="stats-card">
                <span class="stats-card__label">{S.statsTotal}</span>
                <span class="stats-card__value"><span class="stats-card__num">{data.totalCount}</span><span class="stats-card__unit">{S.statsWordUnit}</span></span>
              </div>
            </div>

            <div class="stats-panel">
              <div class="stats-panel__head">
                <span class="stats-panel__title">{fmt(S.statsHeatTitle, { n: String(STATS_WEEKS) })}</span>
                <span class="stats-panel__sub">{S.statsTapHint}</span>
              </div>
              <div class="stats-heat" role="group" aria-label={fmt(S.statsHeatAria, { n: String(STATS_WEEKS) })}>
                <div class="stats-heat__months" aria-hidden="true">
                  {data.heatmap.months.map((m) => (
                    <span
                      key={m.col}
                      class={m.end ? 'stats-heat__month stats-heat__month--end' : 'stats-heat__month'}
                      style={{ left: (m.col / data.heatmap.weeks * 100) + '%' }}
                    >{m.label}</span>
                  ))}
                </div>
                <div class="stats-heat__grid">
                  <span class="stats-heat__weekday" aria-hidden="true" style={{ gridColumn: 1, gridRow: 1 }}>{S.statsWeekdayMon}</span>
                  <span class="stats-heat__weekday" aria-hidden="true" style={{ gridColumn: 1, gridRow: 3 }}>{S.statsWeekdayWed}</span>
                  <span class="stats-heat__weekday" aria-hidden="true" style={{ gridColumn: 1, gridRow: 5 }}>{S.statsWeekdayFri}</span>
                  {data.heatmap.cells.map((cell) => {
                    const pos = { gridColumn: cell.col + 2, gridRow: cell.row + 1 }
                    if (cell.future) {
                      return <span key={cell.date} class="stats-heat__cell stats-heat__cell--future" style={pos} aria-hidden="true" />
                    }
                    const label = cell.count > 0
                      ? fmt(S.statsCellAria, { date: monthDay(cell.date), n: String(cell.count) })
                      : fmt(S.statsCellAriaEmpty, { date: monthDay(cell.date) })
                    const cls = 'stats-heat__cell stats-heat__cell--l' + cell.level + (cell.date === selected ? ' is-selected' : '')
                    return (
                      <button
                        key={cell.date}
                        type="button"
                        class={cls}
                        style={pos}
                        aria-label={label}
                        aria-pressed={cell.date === selected}
                        onClick={() => setSelected(cell.date)}
                      />
                    )
                  })}
                </div>
                <div class="stats-heat__detail-row">
                  <button
                    type="button"
                    class="icon-btn stats-heat__step stats-heat__step--prev"
                    aria-label={S.statsPrevDay}
                    title={S.statsPrevDay}
                    disabled={selectedIndex <= 0}
                    onClick={() => stepDay(-1)}
                  >
                    <ChevronIcon size={18} />
                  </button>
                  <div class="stats-heat__detail" aria-live="polite">
                    {selectedCell && selectedCell.count > 0
                      ? fmt(S.statsDayDetail, { date: monthDay(selected), n: String(selectedCell.count) })
                      : fmt(S.statsDayEmpty, { date: monthDay(selected || data.today) })}
                  </div>
                  <button
                    type="button"
                    class="icon-btn stats-heat__step"
                    aria-label={S.statsNextDay}
                    title={S.statsNextDay}
                    disabled={selectedIndex < 0 || selectedIndex >= selectableCells.length - 1}
                    onClick={() => stepDay(1)}
                  >
                    <ChevronIcon size={18} />
                  </button>
                </div>
                <div class="stats-heat__legend" aria-hidden="true">
                  <span>{S.statsLess}</span>
                  <span class="stats-heat__cell stats-heat__cell--l0" />
                  <span class="stats-heat__cell stats-heat__cell--l1" />
                  <span class="stats-heat__cell stats-heat__cell--l2" />
                  <span class="stats-heat__cell stats-heat__cell--l3" />
                  <span class="stats-heat__cell stats-heat__cell--l4" />
                  <span>{S.statsMore}</span>
                </div>
              </div>
            </div>

            <div class="stats-panel">
              <div class="stats-panel__head">
                <span class="stats-panel__title">{S.statsForecastTitle}</span>
              </div>
              <div class="stats-forecast">
                {data.forecast.map((day, index) => {
                  const pct = Math.round((day.count / maxForecast) * 100)
                  const barClass = 'stats-forecast__bar'
                    + (index === 0 ? ' stats-forecast__bar--today' : '')
                    + (day.count === 0 ? ' stats-forecast__bar--empty' : '')
                  return (
                    <div key={day.date} class="stats-forecast__col">
                      <span class="stats-forecast__count">{day.count > 0 ? day.count : ''}</span>
                      <span class="stats-forecast__track">
                        <span class={barClass} style={{ height: pct + '%' }} />
                      </span>
                      <span class="stats-forecast__day">{index === 0 ? S.statsTodayShort : shortDay(day.date)}</span>
                    </div>
                  )
                })}
              </div>
              <div class="stats-forecast__note">{hasForecast ? S.statsForecastNote : S.statsForecastEmpty}</div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}