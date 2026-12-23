import { Link, type LinkProps } from 'react-router-dom'
import { buttonStyle, type ButtonLook } from './Button'

/**
 * A link that looks like a button. It goes somewhere, so it is a real link: it
 * opens in a new tab, and a screen reader says "link". A button inside a link
 * is not allowed in HTML, and the two would both take a Tab press.
 */
export function ButtonLink({ variant, size, className, ...rest }: LinkProps & ButtonLook) {
  return <Link className={buttonStyle({ variant, size, className })} {...rest} />
}
