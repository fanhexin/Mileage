using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;

namespace Bonjour;

[CompilerGenerated]
[TypeIdentifier("18fbed6d-f2b7-4ec8-a4a4-46282e635308", "Bonjour._IDNSSDEvents_ServiceLostEventHandler")]
public delegate void _IDNSSDEvents_ServiceLostEventHandler([In][MarshalAs(UnmanagedType.Interface)] DNSSDService browser, [In] DNSSDFlags flags, [In] uint ifIndex, [In][MarshalAs(UnmanagedType.BStr)] string serviceName, [In][MarshalAs(UnmanagedType.BStr)] string regtype, [In][MarshalAs(UnmanagedType.BStr)] string domain);
