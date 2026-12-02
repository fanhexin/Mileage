using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;

namespace Bonjour;

[ComImport]
[CompilerGenerated]
[Guid("29DE265F-8402-474F-833A-D4653B23458F")]
[TypeIdentifier]
public interface IDNSSDService
{
	virtual void _VtblGap1_1();

	[MethodImpl(MethodImplOptions.InternalCall, MethodCodeType = MethodCodeType.Runtime)]
	[DispId(2)]
	[return: MarshalAs(UnmanagedType.Interface)]
	DNSSDService Browse([In] DNSSDFlags flags, [In] uint interfaceIndex, [In][MarshalAs(UnmanagedType.BStr)] string regtype, [In][MarshalAs(UnmanagedType.BStr)] string domain, [In][MarshalAs(UnmanagedType.Interface)] DNSSDEventManager eventManager);

	[MethodImpl(MethodImplOptions.InternalCall, MethodCodeType = MethodCodeType.Runtime)]
	[DispId(3)]
	[return: MarshalAs(UnmanagedType.Interface)]
	DNSSDService Resolve([In] DNSSDFlags flags, [In] uint ifIndex, [In][MarshalAs(UnmanagedType.BStr)] string serviceName, [In][MarshalAs(UnmanagedType.BStr)] string regtype, [In][MarshalAs(UnmanagedType.BStr)] string domain, [In][MarshalAs(UnmanagedType.Interface)] DNSSDEventManager eventManager);

	virtual void _VtblGap2_8();

	[MethodImpl(MethodImplOptions.InternalCall, MethodCodeType = MethodCodeType.Runtime)]
	[DispId(12)]
	void Stop();
}
