'use client';

import { useRender } from '@base-ui/react/use-render';
import * as React from 'react';
import {
   Controller,
   type ControllerProps,
   type FieldPath,
   type FieldValues,
   FormProvider,
   useFormContext,
   useFormState,
} from 'react-hook-form';

import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

const Form = FormProvider;

type FormFieldContextValue<
   TFieldValues extends FieldValues = FieldValues,
   TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> = {
   name: TName;
};

const FormFieldContext = React.createContext<FormFieldContextValue | null>(null);

function FormField<
   TFieldValues extends FieldValues = FieldValues,
   TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
   TTransformedValues = TFieldValues,
>(props: ControllerProps<TFieldValues, TName, TTransformedValues>) {
   return (
      <FormFieldContext.Provider value={{ name: props.name }}>
         <Controller {...props} />
      </FormFieldContext.Provider>
   );
}

type FormItemContextValue = {
   id: string;
};

const FormItemContext = React.createContext<FormItemContextValue | null>(null);

function useFormField() {
   const fieldContext = React.useContext(FormFieldContext);
   const itemContext = React.useContext(FormItemContext);
   const { getFieldState } = useFormContext();

   if (!fieldContext) {
      throw new Error('useFormField should be used within <FormField>');
   }
   if (!itemContext) {
      throw new Error('useFormField should be used within <FormItem>');
   }

   const formState = useFormState({ name: fieldContext.name });
   const fieldState = getFieldState(fieldContext.name, formState);
   const { id } = itemContext;

   return {
      id,
      name: fieldContext.name,
      formItemId: `${id}-form-item`,
      formDescriptionId: `${id}-form-item-description`,
      formMessageId: `${id}-form-item-message`,
      ...fieldState,
   };
}

function FormItem({ className, ...props }: React.ComponentProps<'div'>) {
   const id = React.useId();

   return (
      <FormItemContext.Provider value={{ id }}>
         <div data-slot='form-item' className={cn('flex flex-col gap-2', className)} {...props} />
      </FormItemContext.Provider>
   );
}

function FormLabel({ className, ...props }: React.ComponentProps<typeof Label>) {
   const { error, formItemId } = useFormField();

   return (
      <Label
         data-slot='form-label'
         data-error={!!error}
         className={cn(
            'text-xs leading-4 font-normal text-muted-foreground',
            error && 'font-medium text-destructive',
            className,
         )}
         htmlFor={formItemId}
         {...props}
      />
   );
}

type FormControlProps = {
   /** Exactly one element. It receives `id`, `aria-describedby` and `aria-invalid`. */
   children: React.ReactElement;
};

/**
 * Passes `id` / `aria-describedby` / `aria-invalid` to its single child element
 * (replacement for Radix `Slot`). Props already set on the child win.
 */
function FormControl({ children }: FormControlProps) {
   const { error, formItemId, formDescriptionId, formMessageId } = useFormField();

   return useRender({
      render: children,
      props: {
         'data-slot': 'form-control',
         id: formItemId,
         'aria-describedby': !error ? formDescriptionId : `${formDescriptionId} ${formMessageId}`,
         'aria-invalid': !!error,
      },
   });
}

function FormDescription({ className, ...props }: React.ComponentProps<'p'>) {
   const { formDescriptionId } = useFormField();

   return (
      <p
         data-slot='form-description'
         id={formDescriptionId}
         className={cn('text-sm text-muted-foreground', className)}
         {...props}
      />
   );
}

function FormMessage({ className, children, ...props }: React.ComponentProps<'p'>) {
   const { error, formMessageId } = useFormField();
   const body = error ? String(error.message ?? '') : children;

   if (!body) {
      return null;
   }

   return (
      <p
         data-slot='form-message'
         id={formMessageId}
         className={cn('text-sm font-medium text-destructive', className)}
         {...props}
      >
         {body}
      </p>
   );
}

export { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage, useFormField };
