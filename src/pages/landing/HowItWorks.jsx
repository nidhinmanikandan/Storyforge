import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { apiUrl } from '../../utils/apiUrl'

const steps = [
  {
    number: '01',
    title: 'Imagine',
    detail: 'Enter a topic and generate Story content using AI.',
  },
  {
    number: '02',
    title: 'Create',
    detail: 'Customize the design, typography, colors and graphics.',
  },
  {
    number: '03',
    title: 'Publish',
    detail: 'Export your Story or publish directly to Instagram.',
  },
]

export default function HowItWorks({ hasAccess }) {
  return (
    <section id="workflow" className="workflow-section">
      <div className="workflow-heading">
        <p className="section-kicker">03 / A SIMPLE WORKFLOW</p>
        <h2>From first thought<br />to final frame.</h2>
      </div>
      <div className="workflow-steps">
        {steps.map((step) => (
          <article key={step.number} className="workflow-step">
            <span className="workflow-number">{step.number}</span>
            <h3>{step.title}</h3>
            <p>{step.detail}</p>
          </article>
        ))}
      </div>
      <div className="workflow-cta">
        <span>Ready to make your next Story?</span>
        {hasAccess ? (
          <Link to="/editor">Open the studio <ArrowRight size={16} /></Link>
        ) : (
          <a href={apiUrl('/api/auth/instagram/start')}>Connect Instagram <ArrowRight size={16} /></a>
        )}
      </div>
    </section>
  )
}
