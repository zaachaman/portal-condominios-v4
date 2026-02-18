import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Printer, FileText } from 'lucide-react'

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

export default function AdminReport() {
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [generated, setGenerated] = useState(false)

  async function generateReport() {
    setLoading(true)
    setGenerated(false)

    // Get all resident profiles
    const { data: profiles } = await supabase
      .from('profiles')
      .select('*')
      .eq('role', 'resident')
      .order('house_number')

    // Get ALL payments for all houses (to calculate accumulated debt)
    const { data: allPayments } = await supabase
      .from('payments')
      .select('*')
      .order('year', { ascending: true })
      .order('month', { ascending: true })

    const reportRows = (profiles || []).map(house => {
      const housePayments = (allPayments || []).filter(p => p.house_id === house.id)

      // Find payment for selected month/year
      const thisMonthPayment = housePayments.find(p => p.month === month && p.year === year)

      // Calculate accumulated debt: count all pending payments up to and including selected month/year
      const pendingPayments = housePayments.filter(p => {
        const isBeforeOrEqual = p.year < year || (p.year === year && p.month <= month)
        return isBeforeOrEqual && p.status === 'pending'
      })

      const totalDebt = pendingPayments.reduce((sum, p) => sum + Number(p.amount), 0)
      const debtMonths = pendingPayments.length

      // Format payment date
      let paymentDate = '—'
      if (thisMonthPayment?.status === 'paid' && thisMonthPayment?.created_at) {
        paymentDate = new Date(thisMonthPayment.created_at).toLocaleDateString('es-GT', {
          day: '2-digit', month: '2-digit', year: 'numeric'
        })
      }

      return {
        houseNumber: house.house_number,
        residentName: house.resident_name || 'Sin nombre',
        status: thisMonthPayment?.status || 'none',
        paymentDate,
        debtMonths,
        totalDebt,
        amount: thisMonthPayment?.amount || 0
      }
    })

    setRows(reportRows)
    setGenerated(true)
    setLoading(false)
  }

  function handlePrint() {
    window.print()
  }

  const paidCount = rows.filter(r => r.status === 'paid').length
  const pendingCount = rows.filter(r => r.status === 'pending').length
  const totalCollected = rows.filter(r => r.status === 'paid').reduce((s, r) => s + Number(r.amount), 0)
  const totalPending = rows.reduce((s, r) => s + r.totalDebt, 0)

  const years = [2024, 2025, 2026, 2027, 2028]

  return (
    <div>
      {/* This header is hidden when printing */}
      <div className="no-print">
        <div className="page-header">
          <div>
            <h1 className="page-title">Reporte Mensual</h1>
            <p className="page-subtitle">Genera el reporte de pagos por mes</p>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Mes</label>
              <select className="form-select" value={month} onChange={e => setMonth(Number(e.target.value))}>
                {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Año</label>
              <select className="form-select" value={year} onChange={e => setYear(Number(e.target.value))}>
                {years.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <button className="btn btn-primary" onClick={generateReport} disabled={loading}>
              {loading
                ? <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                : <><FileText size={15} /> Generar reporte</>
              }
            </button>
            {generated && (
              <button className="btn btn-gold" onClick={handlePrint}>
                <Printer size={15} /> Imprimir / Guardar PDF
              </button>
            )}
          </div>
        </div>
      </div>

      {/* PRINTABLE REPORT */}
      {generated && (
        <div className="report-wrap">
          {/* Report Header */}
          <div className="report-header">
            <div>
              <h1 className="report-title">Condominio del Valle 2</h1>
              <p className="report-subtitle">Reporte Mensual de Pagos — {MONTHS[month - 1]} {year}</p>
            </div>
            <div className="report-meta">
              <p>Generado el {new Date().toLocaleDateString('es-GT', { day: '2-digit', month: 'long', year: 'numeric' })}</p>
            </div>
          </div>

          {/* Summary */}
          <div className="report-summary">
            <div className="report-stat">
              <span className="report-stat-label">Casas al día</span>
              <span className="report-stat-value green">{paidCount}</span>
            </div>
            <div className="report-stat">
              <span className="report-stat-label">Casas pendientes</span>
              <span className="report-stat-value red">{pendingCount}</span>
            </div>
            <div className="report-stat">
              <span className="report-stat-label">Total cobrado</span>
              <span className="report-stat-value green">Q{totalCollected.toFixed(2)}</span>
            </div>
            <div className="report-stat">
              <span className="report-stat-label">Total por cobrar</span>
              <span className="report-stat-value red">Q{totalPending.toFixed(2)}</span>
            </div>
          </div>

          {/* Table */}
          <table className="report-table">
            <thead>
              <tr>
                <th>Casa</th>
                <th>Residente</th>
                <th>Estado {MONTHS[month - 1]}</th>
                <th>Fecha de pago</th>
                <th>Meses de deuda</th>
                <th>Deuda acumulada</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.houseNumber} className={r.debtMonths > 0 ? 'row-debt' : ''}>
                  <td><strong>Casa {r.houseNumber}</strong></td>
                  <td>{r.residentName}</td>
                  <td>
                    <span className={`report-badge ${r.status === 'paid' ? 'paid' : r.status === 'pending' ? 'pending' : 'none'}`}>
                      {r.status === 'paid' ? 'Pagado' : r.status === 'pending' ? 'Pendiente' : 'Sin cargo'}
                    </span>
                  </td>
                  <td>{r.paymentDate}</td>
                  <td>{r.debtMonths > 0 ? <strong style={{ color: '#c1121f' }}>{r.debtMonths} {r.debtMonths === 1 ? 'mes' : 'meses'}</strong> : '—'}</td>
                  <td>{r.totalDebt > 0 ? <strong style={{ color: '#c1121f' }}>Q{r.totalDebt.toFixed(2)}</strong> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="report-footer">
            <p>Condominio del Valle 2 · Reporte generado automáticamente</p>
          </div>
        </div>
      )}

      {!generated && !loading && (
        <div className="empty-state">
          <FileText />
          <h3>Selecciona mes y año</h3>
          <p>Haz clic en "Generar reporte" para ver el estado de todas las casas</p>
        </div>
      )}
    </div>
  )
}
