import { motion, type HTMLMotionProps } from 'motion/react'
import { forwardRef } from 'react'
import { motionSafeSpring, spatialFast, usePrefersReducedMotion } from '../../lib/motionPresets'

export type ButtonVariant = 'filled' | 'outline' | 'accent-outline'
export type ButtonShape = 'pill' | 'square'

interface ButtonProps extends HTMLMotionProps<'button'> {
  variant?: ButtonVariant
  shape?: ButtonShape
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  filled: 'bg-fabpink text-onaccent hover:brightness-110 disabled:opacity-40',
  outline: 'border border-hairline text-ink hover:bg-surfacehover disabled:opacity-30',
  'accent-outline': 'border border-fabpink text-fabpink hover:bg-fabpink/10 disabled:opacity-30',
}

const SHAPE_CLASSES: Record<ButtonShape, string> = {
  pill: 'rounded-[14px]',
  square: 'rounded-[20px]',
}

/**
 * Shared button: press springs the scale down and back, instead of the plain `active:scale-95`
 * every button used to hand-roll. Deliberately does not animate borderRadius - Framer Motion takes
 * over any style property it's given a target for, which fights the `rounded-2xl`/`rounded-[20px]`
 * class and can leave the button looking like the wrong shape.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'filled', shape = 'pill', className = '', children, ...props },
  ref,
) {
  const reducedMotion = usePrefersReducedMotion()
  return (
    <motion.button
      ref={ref}
      type="button"
      whileTap={{ scale: 0.95 }}
      transition={motionSafeSpring(spatialFast, reducedMotion)}
      className={`${SHAPE_CLASSES[shape]} font-semibold uppercase tracking-wide transition-colors ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    >
      {children}
    </motion.button>
  )
})
