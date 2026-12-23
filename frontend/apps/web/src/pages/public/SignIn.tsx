import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Field, TextInput } from '../../components/ui/Field'
import { rememberWhereTo } from '../../lib/afterSignIn'
import { isValidEmail } from '../../lib/auth'
import { useAuthStore } from '../../store/useAuthStore'
import { routes } from '../../routes'
import { AuthCard } from './AuthCard'

/**
 * Sign in (DESIGN.md 7.4): an email address, nothing else.
 *
 * Whatever is typed, the next screen says the same thing. Nobody can find out
 * who has an account by trying addresses here.
 */
export function SignIn() {
  const requestLink = useAuthStore((s) => s.requestLink)
  const account = useAuthStore((s) => s.account)
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)

  const from = (location.state as { from?: string } | null)?.from

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!isValidEmail(email)) return setError('That does not look like an email address.')
    requestLink(email)
    rememberWhereTo(from)
    navigate(routes.checkEmail, { state: { from } })
  }

  // Already signed in: nothing to do here.
  if (account) return <Navigate to={from ?? routes.trips} replace />

  return (
    <AuthCard
      title="Sign in"
      lead="We'll email you a link that signs you in. No password."
      backTo={routes.welcome}
      footer={
        <>
          New to Caravan Trips?{' '}
          <Link
            to={routes.signUp}
            state={{ from }}
            className="font-medium text-alpine-700 hover:underline dark:text-alpine-300"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Your email" error={error}>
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
          Email me a sign-in link
        </Button>
      </form>
    </AuthCard>
  )
}
