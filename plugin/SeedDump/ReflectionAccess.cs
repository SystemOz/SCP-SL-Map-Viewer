// Copyright (c) 2026 kldhsh123. Licencia GPL-3.0 (ver LICENSE).
// Archivo modificado por iLxnOz en 2026.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Reflection;

namespace SeedDump
{
    internal static class ReflectionAccess
    {
        private const BindingFlags InstanceFlags = BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic;
        private const BindingFlags StaticFlags = BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic;

        public static Type RequireType(string fullName)
        {
            foreach (Assembly assembly in AppDomain.CurrentDomain.GetAssemblies())
            {
                Type type = assembly.GetType(fullName, false);
                if (type != null)
                {
                    return type;
                }
            }

            throw new InvalidOperationException("Required runtime type was not found: " + fullName);
        }

        public static EventInfo RequireEvent(Type type, string name)
        {
            EventInfo eventInfo = FindEvent(type, name);
            if (eventInfo == null)
            {
                throw Missing(type, name);
            }

            return eventInfo;
        }

        public static object Require(object target, string name)
        {
            object value;
            if (!TryGet(target, name, out value) || value == null)
            {
                throw Missing(target == null ? null : target.GetType(), name);
            }

            return value;
        }

        public static object Optional(object target, string name)
        {
            object value;
            return TryGet(target, name, out value) ? value : null;
        }

        public static object RequireStatic(Type type, string name)
        {
            object value;
            if (!TryGetStatic(type, name, out value) || value == null)
            {
                throw Missing(type, name);
            }

            return value;
        }

        public static object OptionalStatic(Type type, string name)
        {
            object value;
            return TryGetStatic(type, name, out value) ? value : null;
        }

        public static bool TryGet(object target, string name, out object value)
        {
            if (target == null)
            {
                value = null;
                return false;
            }

            Type type = target.GetType();
            PropertyInfo property = FindProperty(type, name, InstanceFlags);
            if (property != null && property.GetIndexParameters().Length == 0)
            {
                value = property.GetValue(target, null);
                return true;
            }

            FieldInfo field = FindField(type, name, InstanceFlags);
            if (field != null)
            {
                value = field.GetValue(target);
                return true;
            }

            PropertyInfo interfaceProperty = FindInterfaceProperty(type, name);
            if (interfaceProperty != null)
            {
                value = interfaceProperty.GetValue(target, null);
                return true;
            }

            FieldInfo backingField = FindField(type, "<" + name + ">k__BackingField", InstanceFlags);
            if (backingField != null)
            {
                value = backingField.GetValue(target);
                return true;
            }

            value = null;
            return false;
        }

        public static bool TryGetStatic(Type type, string name, out object value)
        {
            PropertyInfo property = FindProperty(type, name, StaticFlags);
            if (property != null && property.GetIndexParameters().Length == 0)
            {
                value = property.GetValue(null, null);
                return true;
            }

            FieldInfo field = FindField(type, name, StaticFlags);
            if (field != null)
            {
                value = field.GetValue(null);
                return true;
            }

            value = null;
            return false;
        }

        public static object Invoke(object target, string methodName, params object[] arguments)
        {
            if (target == null)
            {
                throw new ArgumentNullException(nameof(target));
            }

            MethodInfo method = FindMethod(target.GetType(), methodName, arguments);
            if (method == null)
            {
                throw Missing(target.GetType(), methodName + "()");
            }

            return method.Invoke(target, arguments);
        }

        public static List<object> Items(object enumerable)
        {
            if (enumerable == null)
            {
                return new List<object>();
            }

            IEnumerable source = enumerable as IEnumerable;
            if (source == null)
            {
                throw new InvalidOperationException(enumerable.GetType().FullName + " is not enumerable.");
            }

            List<object> result = new List<object>();
            foreach (object item in source)
            {
                result.Add(item);
            }

            return result;
        }

        public static long EnumValue(object value)
        {
            return Convert.ToInt64(value, CultureInfo.InvariantCulture);
        }

        public static string RuntimeName(object value)
        {
            return value == null ? null : value.GetType().FullName;
        }

        public static bool IsType(object value, string fullName)
        {
            for (Type type = value == null ? null : value.GetType(); type != null; type = type.BaseType)
            {
                if (type.FullName == fullName)
                {
                    return true;
                }
            }

            return false;
        }

        private static PropertyInfo FindProperty(Type type, string name, BindingFlags flags)
        {
            for (Type current = type; current != null; current = current.BaseType)
            {
                PropertyInfo property = current.GetProperty(name, flags | BindingFlags.DeclaredOnly);
                if (property != null)
                {
                    return property;
                }
            }

            return null;
        }

        private static FieldInfo FindField(Type type, string name, BindingFlags flags)
        {
            for (Type current = type; current != null; current = current.BaseType)
            {
                FieldInfo field = current.GetField(name, flags | BindingFlags.DeclaredOnly);
                if (field != null)
                {
                    return field;
                }
            }

            return null;
        }

        private static PropertyInfo FindInterfaceProperty(Type type, string name)
        {
            foreach (Type interfaceType in type.GetInterfaces())
            {
                PropertyInfo property = interfaceType.GetProperty(name, BindingFlags.Instance | BindingFlags.Public);
                if (property != null && property.GetMethod != null)
                {
                    return property;
                }
            }

            return null;
        }

        private static EventInfo FindEvent(Type type, string name)
        {
            for (Type current = type; current != null; current = current.BaseType)
            {
                EventInfo eventInfo = current.GetEvent(name, StaticFlags | BindingFlags.DeclaredOnly);
                if (eventInfo != null)
                {
                    return eventInfo;
                }
            }

            return null;
        }

        private static MethodInfo FindMethod(Type type, string name, object[] arguments)
        {
            for (Type current = type; current != null; current = current.BaseType)
            {
                foreach (MethodInfo method in current.GetMethods(InstanceFlags | BindingFlags.DeclaredOnly))
                {
                    if (method.Name != name || method.IsGenericMethodDefinition)
                    {
                        continue;
                    }

                    ParameterInfo[] parameters = method.GetParameters();
                    if (parameters.Length != arguments.Length)
                    {
                        continue;
                    }

                    bool compatible = true;
                    for (int index = 0; index < parameters.Length; index++)
                    {
                        if (arguments[index] != null && !parameters[index].ParameterType.IsInstanceOfType(arguments[index]))
                        {
                            compatible = false;
                            break;
                        }
                    }

                    if (compatible)
                    {
                        return method;
                    }
                }
            }

            return null;
        }

        private static Exception Missing(Type type, string member)
        {
            return new MissingMemberException(type == null ? "<null>" : type.FullName, member);
        }
    }

    internal sealed class ReferenceEqualityComparer : IEqualityComparer<object>
    {
        public static readonly ReferenceEqualityComparer Instance = new ReferenceEqualityComparer();

        public new bool Equals(object left, object right)
        {
            return ReferenceEquals(left, right);
        }

        public int GetHashCode(object value)
        {
            return System.Runtime.CompilerServices.RuntimeHelpers.GetHashCode(value);
        }
    }
}
