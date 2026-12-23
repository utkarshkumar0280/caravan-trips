import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Field, TextInput } from '../../components/ui/Field'
import { rememberWhereTo } from '../../lib/afterSignIn'
import { isValidEmail } from '../../lib/auth'
import { useAuthStore } from '../../store/useAuthStore'
import { routes } from '../../routes'
import { AuthCard } from './AuthCard'

/**
 * Create an account (DESIGN.md 7.4). Your name and your email, then we send a
 * link. There is no password to pick, forget or store.
 */
export function SignUp() {
  const requestLink = useAuthStore((s) => s.requestLink)
  const account = useAuthStore((s) => s.account)
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)

  const solo = params.get('kind') === 'solo'
  const from = (location.state as { from?: string } | null)?.from

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return setError('Tell us what to call you.')
    if (!isValidEmail(email)) return setError('That does not look like an email address.')
    // The kind rides along, so clicking the link lands in the right onboarding.
    requestLink(email, name, solo ? 'solo' : 'group')
    rememberWhereTo(from)
    navigate(routes.checkEmail, { state: { from } })
  }

  // Already signed in: straight on to what a new account would do next.
  const next = solo
    ? routes.soloSetup
    : params.get('kind') === 'group'
      ? routes.newTrip
      : routes.trips
  if (account) return <Navigate to={from ?? next} replace />

  return (
    <AuthCard
      title="Create your account"
      lead={
        solo
          ? 'Your solo trip is yours alone, so it needs an account from the start.'
          : "We'll email you a link. No password."
      }
      backTo={solo ? routes.startSolo : routes.startGroup}
      footer={
        <>
          Already have an account?{' '}
          <TextLink to={routes.signIn} from={from}>
            Sign in
          </TextLink>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Your name" error={error && !name.trim() ? error : null}>
          {(id) => (
            <TextInput
              id={id}
              name="name"
              autoComplete="name"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                setError(null)
              }}
              placeholder="Utkarsh Kumar"
            />
          )}
        </Field>

        <Field
          label="Your email"
          hint="This is where your sign-in links go."
          error={error && name.trim() ? error : null}
        >
          {(id) => (
            <TextInput
              id={id}
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                setError(null)
              }}
              placeholder="you@example.com"
            />
          )}
        </Field>

        <Button type="submit" variant="primary" className="w-full sm:w-auto">
          Email me a link
        </Button>
      </form>
    </AuthCard>
  )
}

function TextLink({ to, from, children }: { to: string; from?: string; children: string }) {
  return (
    <Link
      to={to}
      state={{ from }}
      className="font-medium text-alpine-700 hover:underline dark:text-alpine-300"
    >
      {children}
    </Link>
  )
}
