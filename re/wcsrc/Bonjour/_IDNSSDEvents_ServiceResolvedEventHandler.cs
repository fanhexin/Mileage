using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;

namespace Bonjour;

[TypeIdentifier("18fbed6d-f2b7-4ec8-a4a4-46282e635308", "Bonjour._IDNSSDEvents_ServiceResolvedEventHandler")]
[CompilerGenerated]
public delegate void _IDNSSDEvents_ServiceResolvedEventHandler([In][MarshalAs(UnmanagedType.Interface)] DNSSDService service, [In] DNSSDFlags flags, [In] uint ifIndex, [In][MarshalAs(UnmanagedType.BStr)] string fullname, [In][MarshalAs(UnmanagedType.BStr)] string hostname, [In] ushort port, [In][MarshalAs(UnmanagedType.Interface)] TXTRecord record);
